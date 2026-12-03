import type {
  DailyLearningPlan,
  PersonalizationPreferences,
  UserProfile,
} from "@/features/personalization/personalization.types";
import { rankVocabularyRecommendations } from "@/features/personalization/recommendation.engine";
import { getLocalDateKey } from "@/features/shared/date";
import { calculateGoalPercent, isLearningRecordDue } from "@/features/shared/learning-rules";
import type {
  LearningActivity,
  LearningRecord,
  NotebookRecord,
  StudySession,
  VocabularyEntry,
} from "@/features/shared/types";

/**
 * Generates a dynamic daily learning plan respecting the user's study time & daily goals,
 * while never hiding overdue reviews even if they exceed the daily target.
 */
export function generateDailyLearningPlan(params: {
  entries: readonly VocabularyEntry[];
  toeicCollectionIds: ReadonlySet<string>;
  profile: Pick<UserProfile, "id" | "englishLevel" | "targetLevel" | "learningPurpose">;
  preferences: PersonalizationPreferences;
  learningRecords: Record<string, LearningRecord>;
  notebookRecords: Record<string, NotebookRecord>;
  activities: LearningActivity[];
  activeSession: StudySession | null;
  placementKnownWordIds?: ReadonlySet<string>;
  now?: Date;
}): DailyLearningPlan {
  const now = params.now ?? new Date();
  const dateKey = getLocalDateKey(now);

  // 1. All due reviews (never hidden behind daily caps)
  const dueEntries: Array<{ id: string; dueAt: number }> = [];
  const weakEntries: Array<{ id: string; incorrect: number }> = [];

  for (const entry of params.entries) {
    const rec = params.learningRecords[entry.id];
    if (!rec) continue;
    if (isLearningRecordDue(rec, now)) {
      const dueAt = rec.nextReviewAt ? new Date(rec.nextReviewAt).getTime() : 0;
      dueEntries.push({ id: entry.id, dueAt });
    } else if (rec.incorrectCount > 0) {
      weakEntries.push({ id: entry.id, incorrect: rec.incorrectCount });
    }
  }

  dueEntries.sort((a, b) => a.dueAt - b.dueAt);
  weakEntries.sort((a, b) => b.incorrect - a.incorrect);

  const dueReviewIds = dueEntries.map((d) => d.id);
  const dueSet = new Set(dueReviewIds);

  // Time budget calculation (~0.4 min per review, ~1 min per new word, ~0.7 min per quiz q)
  const studyMinutes = Math.max(5, params.preferences.dailyStudyMinutes);
  const reviewMinutes = Math.min(studyMinutes * 0.5, dueReviewIds.length * 0.4);
  const remainingMinutes = Math.max(3, studyMinutes - reviewMinutes);

  const maxWeakByTime = Math.max(3, Math.floor((remainingMinutes * 0.35) / 0.8));
  const weakWordIds = weakEntries.slice(0, Math.min(8, maxWeakByTime)).map((w) => w.id);

  // 2. New vocabulary recommendations (excluding mastered & due)
  const todayActivity = params.activities.find((a) => a.dateKey === dateKey);
  const completedTodayWords = todayActivity?.wordsCount ?? 0;
  const dailyGoalWords = Math.max(1, params.preferences.dailyNewWordsGoal);
  const remainingNewGoal = Math.max(0, dailyGoalWords - completedTodayWords);
  const timeCappedNew = Math.max(1, Math.floor((remainingMinutes * 0.45) / 0.9));
  const desiredNewCount =
    remainingNewGoal > 0 ? Math.min(remainingNewGoal, Math.max(dailyGoalWords, timeCappedNew)) : Math.min(5, dailyGoalWords);

  const excludeForNew = new Set<string>([...dueSet, ...weakWordIds]);
  const newRecommendations = rankVocabularyRecommendations(
    {
      entries: params.entries,
      toeicCollectionIds: params.toeicCollectionIds,
      profile: params.profile,
      preferences: params.preferences,
      learningRecords: params.learningRecords,
      notebookRecords: params.notebookRecords,
    },
    {
      limit: desiredNewCount,
      onlyNew: true,
      excludeIds: excludeForNew,
      ...(params.placementKnownWordIds ? { placementKnownWordIds: params.placementKnownWordIds } : {}),
      now,
    },
  );
  const newWordIds = newRecommendations.map((r) => r.entry.id);

  // 3. Personalized short quiz pool (weak + due + newly recommended)
  const quizQuestionCount = studyMinutes >= 20 ? 10 : studyMinutes >= 10 ? 8 : 5;
  const quizPool: string[] = [];
  const quizSeen = new Set<string>();
  for (const id of [...weakWordIds, ...dueReviewIds, ...newWordIds]) {
    if (!quizSeen.has(id)) {
      quizSeen.add(id);
      quizPool.push(id);
      if (quizPool.length >= quizQuestionCount) break;
    }
  }

  const estimatedMinutes = Math.max(
    3,
    Math.round(
      dueReviewIds.length * 0.4 +
        weakWordIds.length * 0.7 +
        newWordIds.length * 0.9 +
        quizQuestionCount * 0.6,
    ),
  );

  return {
    dateKey,
    dueReviewIds,
    weakWordIds,
    newWordIds,
    quizWordIds: quizPool,
    quizQuestionCount,
    estimatedMinutes,
    dailyGoalWords,
    completedTodayWords,
    goalPercent: calculateGoalPercent(completedTodayWords, dailyGoalWords),
    unfinishedSessionId:
      params.activeSession && !params.activeSession.completedAt ? params.activeSession.id : null,
    unfinishedSessionTitle:
      params.activeSession && !params.activeSession.completedAt ? params.activeSession.title : null,
  };
}
