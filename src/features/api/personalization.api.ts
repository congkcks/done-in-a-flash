import { apiRequest } from "@/features/api/http-client";
import { updateApiPreferences, updateApiProfile } from "@/features/api/profile.api";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { buildAdaptiveQuizPlan } from "@/features/personalization/adaptive-quiz.engine";
import { generateDailyLearningPlan } from "@/features/personalization/daily-plan.engine";
import type { PersonalizationRepository } from "@/features/personalization/personalization.repository";
import type {
  AdaptiveQuizPlan,
  DailyLearningPlan,
  OnboardingInput,
  PersonalizationPreferences,
  PlacementTestResult,
  UserProfile,
  VocabularyRecommendation,
} from "@/features/personalization/personalization.types";
import {
  collectPlacementKnownWordIds,
  compareLearningLevels,
  suggestTargetLevel,
} from "@/features/personalization/placement-test.engine";
import { rankVocabularyRecommendations } from "@/features/personalization/recommendation.engine";
import type { QuizRepository } from "@/features/quiz/quiz.repository";
import {
  applyQuizAnswerToLearningRecord,
  createEmptyLearningRecord,
} from "@/features/shared/learning-rules";
import type { LearningRecord } from "@/features/shared/types";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

export function createApiPersonalizationRepository(
  quizRepo: QuizRepository,
): PersonalizationRepository {
  return {
    getProfile(): UserProfile {
      return getCloudSnapshot().profile;
    },

    async updateProfile(partial: Partial<UserProfile>): Promise<UserProfile> {
      return updateApiProfile(partial);
    },

    getPreferences(): PersonalizationPreferences {
      return getCloudSnapshot().preferences;
    },

    async updatePreferences(
      partial: Partial<PersonalizationPreferences>,
    ): Promise<PersonalizationPreferences> {
      return updateApiPreferences(partial);
    },

    async completeOnboarding(input: OnboardingInput) {
      const profile = await this.updateProfile({
        displayName: input.displayName,
        englishLevel: input.englishLevel,
        targetLevel: input.targetLevel,
        learningPurpose: input.learningPurpose,
        onboardingCompleted: true,
      });
      const preferences = await this.updatePreferences({
        dailyNewWordsGoal: input.dailyNewWordsGoal,
        dailyReviewGoal: Math.max(15, input.dailyNewWordsGoal * 2),
        dailyStudyMinutes: input.dailyStudyMinutes,
        pronunciationAccent: input.accent,
        preferredTopics: input.preferredTopics,
        targetExam: input.targetExam,
      });
      return { profile, preferences };
    },

    getRecommendations(limit = 10): VocabularyRecommendation[] {
      const store = getVocabularyStoreSnapshot();
      if (store.status !== "ready") return [];
      const snap = getCloudSnapshot();
      const placementKnownWordIds = collectPlacementKnownWordIds(snap.placementHistory);
      return rankVocabularyRecommendations(
        {
          entries: store.entries,
          toeicCollectionIds: store.indexes.toeicCollectionIds,
          profile: snap.profile,
          preferences: snap.preferences,
          learningRecords: snap.learningRecords,
          notebookRecords: snap.notebookRecords,
        },
        { limit, placementKnownWordIds },
      );
    },

    getDailyPlan(): DailyLearningPlan {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
      const placementKnownWordIds = collectPlacementKnownWordIds(snap.placementHistory);
      return generateDailyLearningPlan({
        entries: store.entries,
        toeicCollectionIds: store.indexes.toeicCollectionIds,
        profile: snap.profile,
        preferences: snap.preferences,
        learningRecords: snap.learningRecords,
        notebookRecords: snap.notebookRecords,
        activities: snap.activities,
        activeSession: snap.activeFlashcardSession,
        placementKnownWordIds,
      });
    },

    getPlacementHistory(): PlacementTestResult[] {
      return getCloudSnapshot().placementHistory;
    },

    async savePlacementResult(result: PlacementTestResult): Promise<PlacementTestResult> {
      const snap = getCloudSnapshot();
      const recommendedTarget =
        result.recommendedTargetLevel ??
        suggestTargetLevel(result.estimatedLevel, {
          learningPurpose: snap.profile.learningPurpose,
          targetExam: snap.preferences.targetExam,
        });

      const nextTargetLevel =
        compareLearningLevels(snap.profile.targetLevel, result.estimatedLevel) <= 0
          ? recommendedTarget
          : snap.profile.targetLevel;

      const enrichedResult: PlacementTestResult = {
        ...result,
        recommendedTargetLevel: recommendedTarget,
      };

      const now = new Date();
      const answeredItems = enrichedResult.answeredItems ?? [];
      const recordUpdates: LearningRecord[] = [];
      const nextRecords: Record<string, LearningRecord> = { ...snap.learningRecords };
      for (const item of answeredItems) {
        if (!item.vocabularyId) continue;
        const existing =
          nextRecords[item.vocabularyId] ??
          createEmptyLearningRecord(item.vocabularyId, snap.userId);
        const updatedRec = applyQuizAnswerToLearningRecord(existing, item.isCorrect, now);
        nextRecords[item.vocabularyId] = updatedRec;
        recordUpdates.push(updatedRec);
      }

      updateCloudSnapshot((prev) => ({
        ...prev,
        learningRecords: nextRecords,
        placementHistory: [enrichedResult, ...prev.placementHistory].slice(0, 10),
      }));

      await this.updateProfile({
        englishLevel: enrichedResult.estimatedLevel,
        targetLevel: nextTargetLevel,
      });

      await enqueueCloudMutation({
        id: `placement-${enrichedResult.id}`,
        kind: "upsert",
        description: "Lưu kết quả kiểm tra đầu vào",
        run: async () => {
          await apiRequest("/api/placement-tests", {
            method: "POST",
            body: JSON.stringify({
              estimatedLevel: enrichedResult.estimatedLevel,
              targetLevel: nextTargetLevel,
              score: enrichedResult.score,
              totalQuestions: enrichedResult.totalQuestions,
              assessmentDetails: {
                breakdownByLevel: enrichedResult.breakdownByLevel,
                recommendedTargetLevel: recommendedTarget,
                answeredItems,
                disclaimer: enrichedResult.disclaimer,
              },
              recordUpdates,
              completedAt: enrichedResult.completedAt,
            }),
          });
        },
      });

      return enrichedResult;
    },

    generateAdaptiveQuiz(options: { count?: number; seed?: number } = {}) {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
      const plan: AdaptiveQuizPlan = buildAdaptiveQuizPlan({
        entries: store.entries,
        toeicCollectionIds: store.indexes.toeicCollectionIds,
        profile: snap.profile,
        preferences: snap.preferences,
        learningRecords: snap.learningRecords,
        notebookRecords: snap.notebookRecords,
        quizAttempts: snap.quizAttempts,
        ...(options.count !== undefined ? { requestedCount: options.count } : {}),
      });

      const quiz = quizRepo.generateQuiz({
        source: "custom",
        wordIds: plan.prioritizedWordIds,
        kinds: plan.prioritizedKinds,
        count: plan.questionCount,
        seed: options.seed ?? Date.now(),
      });

      return { plan, quiz };
    },

    async exportUserData(): Promise<string> {
      const snap = getCloudSnapshot();
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          mode: "api",
          userId: snap.userId,
          email: snap.email,
          profile: snap.profile,
          preferences: snap.preferences,
          learningRecords: snap.learningRecords,
          notebookRecords: snap.notebookRecords,
          notebookCollections: snap.notebookCollections,
          quizAttempts: snap.quizAttempts,
          activities: snap.activities,
          placementHistory: snap.placementHistory,
        },
        null,
        2,
      );
    },
  };
}
