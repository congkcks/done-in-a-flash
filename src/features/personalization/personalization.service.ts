import { mockQuizRepository } from "@/features/mock/quiz.mock";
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
import { getCurrentAuthSession } from "@/features/shared/demo-auth";
import {
  applyQuizAnswerToLearningRecord,
  createEmptyLearningRecord,
} from "@/features/shared/learning-rules";
import { getPersistedState, updatePersistedState } from "@/features/shared/storage";
import type { LearningRecord } from "@/features/shared/types";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

const PLACEMENT_HISTORY_KEY_PREFIX = "vocabup:placement-history:v1:";
const PROFILE_META_KEY_PREFIX = "vocabup:profile-meta:v1:";

interface LocalProfileMeta {
  displayName: string;
  avatarUrl: string | null;
  englishLevel: UserProfile["englishLevel"];
  targetLevel: UserProfile["targetLevel"];
  learningPurpose: UserProfile["learningPurpose"];
  timezone: string;
  onboardingCompleted: boolean;
  dailyReviewGoal: number;
  dailyStudyMinutes: number;
  preferredLearningModes: PersonalizationPreferences["preferredLearningModes"];
  preferredTopics: string[];
  targetExam: PersonalizationPreferences["targetExam"];
  notificationPreferences: PersonalizationPreferences["notificationPreferences"];
  createdAt: string;
  updatedAt: string;
}

function readLocalProfileMeta(userId: string): LocalProfileMeta {
  const auth = getCurrentAuthSession();
  const state = getPersistedState();
  const nowIso = new Date().toISOString();
  const defaults: LocalProfileMeta = {
    displayName: auth.name || "Minh Anh",
    avatarUrl: null,
    englishLevel: state.preferences.preferredLevel,
    targetLevel: state.preferences.preferredLevel === "B1" ? "TOEIC" : "B1",
    learningPurpose: "general",
    timezone: "Asia/Ho_Chi_Minh",
    onboardingCompleted: false,
    dailyReviewGoal: Math.max(20, state.preferences.dailyGoalWords * 2),
    dailyStudyMinutes: 15,
    preferredLearningModes: ["flashcard", "quiz", "review"],
    preferredTopics: [],
    targetExam: state.preferences.preferredLevel === "TOEIC" ? "toeic" : "none",
    notificationPreferences: { dailyReminder: true, reviewAlerts: true },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(`${PROFILE_META_KEY_PREFIX}${userId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalProfileMeta>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function writeLocalProfileMeta(userId: string, meta: LocalProfileMeta): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${PROFILE_META_KEY_PREFIX}${userId}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export const mockPersonalizationRepository: PersonalizationRepository = {
  getProfile(): UserProfile {
    const auth = getCurrentAuthSession();
    const meta = readLocalProfileMeta(auth.userId);
    return {
      id: auth.userId,
      displayName: meta.displayName,
      avatarUrl: meta.avatarUrl,
      englishLevel: meta.englishLevel,
      targetLevel: meta.targetLevel,
      learningPurpose: meta.learningPurpose,
      timezone: meta.timezone,
      onboardingCompleted: meta.onboardingCompleted,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
    };
  },

  async updateProfile(partial: Partial<UserProfile>): Promise<UserProfile> {
    const auth = getCurrentAuthSession();
    const current = readLocalProfileMeta(auth.userId);
    const updated: LocalProfileMeta = {
      ...current,
      ...(partial.displayName !== undefined ? { displayName: partial.displayName } : {}),
      ...(partial.avatarUrl !== undefined ? { avatarUrl: partial.avatarUrl } : {}),
      ...(partial.englishLevel !== undefined ? { englishLevel: partial.englishLevel } : {}),
      ...(partial.targetLevel !== undefined ? { targetLevel: partial.targetLevel } : {}),
      ...(partial.learningPurpose !== undefined
        ? { learningPurpose: partial.learningPurpose }
        : {}),
      ...(partial.timezone !== undefined ? { timezone: partial.timezone } : {}),
      ...(partial.onboardingCompleted !== undefined
        ? { onboardingCompleted: partial.onboardingCompleted }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    writeLocalProfileMeta(auth.userId, updated);
    if (partial.englishLevel) {
      updatePersistedState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, preferredLevel: partial.englishLevel! },
      }));
    }
    return this.getProfile();
  },

  getPreferences(): PersonalizationPreferences {
    const auth = getCurrentAuthSession();
    const state = getPersistedState();
    const meta = readLocalProfileMeta(auth.userId);
    return {
      dailyNewWordsGoal: state.preferences.dailyGoalWords,
      dailyReviewGoal: meta.dailyReviewGoal,
      dailyStudyMinutes: meta.dailyStudyMinutes,
      preferredLearningModes: meta.preferredLearningModes,
      pronunciationAccent: state.preferences.accent,
      preferredTopics: meta.preferredTopics,
      targetExam: meta.targetExam,
      notificationPreferences: meta.notificationPreferences,
    };
  },

  async updatePreferences(
    partial: Partial<PersonalizationPreferences>,
  ): Promise<PersonalizationPreferences> {
    const auth = getCurrentAuthSession();
    const current = readLocalProfileMeta(auth.userId);
    const updatedMeta: LocalProfileMeta = {
      ...current,
      ...(partial.dailyReviewGoal !== undefined
        ? { dailyReviewGoal: partial.dailyReviewGoal }
        : {}),
      ...(partial.dailyStudyMinutes !== undefined
        ? { dailyStudyMinutes: partial.dailyStudyMinutes }
        : {}),
      ...(partial.preferredLearningModes !== undefined
        ? { preferredLearningModes: partial.preferredLearningModes }
        : {}),
      ...(partial.preferredTopics !== undefined
        ? { preferredTopics: partial.preferredTopics }
        : {}),
      ...(partial.targetExam !== undefined ? { targetExam: partial.targetExam } : {}),
      ...(partial.notificationPreferences !== undefined
        ? { notificationPreferences: partial.notificationPreferences }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    writeLocalProfileMeta(auth.userId, updatedMeta);

    updatePersistedState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...(partial.dailyNewWordsGoal !== undefined
          ? { dailyGoalWords: partial.dailyNewWordsGoal }
          : {}),
        ...(partial.pronunciationAccent !== undefined
          ? { accent: partial.pronunciationAccent }
          : {}),
      },
    }));

    return this.getPreferences();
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
    const state = getPersistedState();
    const placementKnownWordIds = collectPlacementKnownWordIds(this.getPlacementHistory());
    return rankVocabularyRecommendations(
      {
        entries: store.entries,
        toeicCollectionIds: store.indexes.toeicCollectionIds,
        profile: this.getProfile(),
        preferences: this.getPreferences(),
        learningRecords: state.learningRecords,
        notebookRecords: state.notebookRecords,
      },
      { limit, placementKnownWordIds },
    );
  },

  getDailyPlan(): DailyLearningPlan {
    const store = getVocabularyStoreSnapshot();
    const state = getPersistedState();
    const placementKnownWordIds = collectPlacementKnownWordIds(this.getPlacementHistory());
    return generateDailyLearningPlan({
      entries: store.entries,
      toeicCollectionIds: store.indexes.toeicCollectionIds,
      profile: this.getProfile(),
      preferences: this.getPreferences(),
      learningRecords: state.learningRecords,
      notebookRecords: state.notebookRecords,
      activities: state.activities,
      activeSession: state.activeFlashcardSession,
      placementKnownWordIds,
    });
  },

  getPlacementHistory(): PlacementTestResult[] {
    if (typeof window === "undefined") return [];
    const auth = getCurrentAuthSession();
    try {
      const raw = window.localStorage.getItem(`${PLACEMENT_HISTORY_KEY_PREFIX}${auth.userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PlacementTestResult[]) : [];
    } catch {
      return [];
    }
  },

  async savePlacementResult(result: PlacementTestResult): Promise<PlacementTestResult> {
    const currentProfile = this.getProfile();
    const currentPrefs = this.getPreferences();
    const recommendedTarget =
      result.recommendedTargetLevel ??
      suggestTargetLevel(result.estimatedLevel, {
        learningPurpose: currentProfile.learningPurpose,
        targetExam: currentPrefs.targetExam,
      });

    const nextTargetLevel =
      compareLearningLevels(currentProfile.targetLevel, result.estimatedLevel) <= 0
        ? recommendedTarget
        : currentProfile.targetLevel;

    const enrichedResult: PlacementTestResult = {
      ...result,
      recommendedTargetLevel: recommendedTarget,
    };

    if (typeof window !== "undefined") {
      const auth = getCurrentAuthSession();
      const history = [enrichedResult, ...this.getPlacementHistory()].slice(0, 10);
      try {
        window.localStorage.setItem(
          `${PLACEMENT_HISTORY_KEY_PREFIX}${auth.userId}`,
          JSON.stringify(history),
        );
      } catch {
        // Ignore quota errors
      }
    }

    const answeredItems = enrichedResult.answeredItems ?? [];
    if (answeredItems.length > 0) {
      const now = new Date();
      updatePersistedState((prev) => {
        const nextRecords: Record<string, LearningRecord> = { ...prev.learningRecords };
        for (const item of answeredItems) {
          if (!item.vocabularyId) continue;
          const existing =
            nextRecords[item.vocabularyId] ??
            createEmptyLearningRecord(item.vocabularyId, prev.userId);
          nextRecords[item.vocabularyId] = applyQuizAnswerToLearningRecord(
            existing,
            item.isCorrect,
            now,
          );
        }
        return { ...prev, learningRecords: nextRecords };
      });
    }

    await this.updateProfile({
      englishLevel: enrichedResult.estimatedLevel,
      targetLevel: nextTargetLevel,
    });
    return enrichedResult;
  },

  generateAdaptiveQuiz(options: { count?: number; seed?: number } = {}) {
    const store = getVocabularyStoreSnapshot();
    const state = getPersistedState();
    const plan: AdaptiveQuizPlan = buildAdaptiveQuizPlan({
      entries: store.entries,
      toeicCollectionIds: store.indexes.toeicCollectionIds,
      profile: this.getProfile(),
      preferences: this.getPreferences(),
      learningRecords: state.learningRecords,
      notebookRecords: state.notebookRecords,
      quizAttempts: state.quizAttempts,
      ...(options.count !== undefined ? { requestedCount: options.count } : {}),
    });

    const quiz = mockQuizRepository.generateQuiz({
      source: "custom",
      wordIds: plan.prioritizedWordIds,
      kinds: plan.prioritizedKinds,
      count: plan.questionCount,
      seed: options.seed ?? Date.now(),
    });

    return { plan, quiz };
  },

  async exportUserData(): Promise<string> {
    const payload = {
      exportedAt: new Date().toISOString(),
      mode: "mock",
      profile: this.getProfile(),
      preferences: this.getPreferences(),
      state: getPersistedState(),
      placementHistory: this.getPlacementHistory(),
    };
    return JSON.stringify(payload, null, 2);
  },
};
