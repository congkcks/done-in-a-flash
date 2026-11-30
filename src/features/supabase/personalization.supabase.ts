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
import { rankVocabularyRecommendations } from "@/features/personalization/recommendation.engine";
import type { QuizRepository } from "@/features/quiz/quiz.repository";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import type { Json } from "@/features/supabase/database.types";
import {
  updateSupabasePreferences,
  updateSupabaseProfile,
} from "@/features/supabase/profile.supabase";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/supabase/sync.service";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

export function createSupabasePersonalizationRepository(
  getClient: () => TypedSupabaseClient | null,
  quizRepo: QuizRepository,
): PersonalizationRepository {
  return {
    getProfile(): UserProfile {
      return getCloudSnapshot().profile;
    },

    async updateProfile(partial: Partial<UserProfile>): Promise<UserProfile> {
      const client = getClient();
      if (!client) {
        throw new Error("Không thể kết nối Supabase để cập nhật hồ sơ.");
      }
      return updateSupabaseProfile(client, partial);
    },

    getPreferences(): PersonalizationPreferences {
      return getCloudSnapshot().preferences;
    },

    async updatePreferences(
      partial: Partial<PersonalizationPreferences>,
    ): Promise<PersonalizationPreferences> {
      const client = getClient();
      if (!client) {
        throw new Error("Không thể kết nối Supabase để cập nhật tùy chọn.");
      }
      return updateSupabasePreferences(client, partial);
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
      return rankVocabularyRecommendations(
        {
          entries: store.entries,
          toeicCollectionIds: store.indexes.toeicCollectionIds,
          profile: snap.profile,
          preferences: snap.preferences,
          learningRecords: snap.learningRecords,
          notebookRecords: snap.notebookRecords,
        },
        { limit },
      );
    },

    getDailyPlan(): DailyLearningPlan {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
      return generateDailyLearningPlan({
        entries: store.entries,
        toeicCollectionIds: store.indexes.toeicCollectionIds,
        profile: snap.profile,
        preferences: snap.preferences,
        learningRecords: snap.learningRecords,
        notebookRecords: snap.notebookRecords,
        activities: snap.activities,
        activeSession: snap.activeFlashcardSession,
      });
    },

    getPlacementHistory(): PlacementTestResult[] {
      return getCloudSnapshot().placementHistory;
    },

    async savePlacementResult(result: PlacementTestResult): Promise<PlacementTestResult> {
      updateCloudSnapshot((prev) => ({
        ...prev,
        placementHistory: [result, ...prev.placementHistory].slice(0, 10),
      }));

      await this.updateProfile({ englishLevel: result.estimatedLevel });

      await enqueueCloudMutation(getClient(), {
        id: `placement-${result.id}`,
        kind: "upsert",
        description: "Lưu kết quả kiểm tra đầu vào",
        run: async (client, userId) => {
          const { error } = await client.from("placement_test_attempts").insert({
            user_id: userId,
            estimated_level: result.estimatedLevel,
            score: result.score,
            total_questions: result.totalQuestions,
            assessment_details: {
              breakdownByLevel: result.breakdownByLevel,
              disclaimer: result.disclaimer,
            } as unknown as Json,
            completed_at: result.completedAt,
          });
          if (error) throw error;
        },
      });

      return result;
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
          mode: "supabase",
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
