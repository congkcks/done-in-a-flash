import type {
  LevelProgressBreakdown,
  ProgressActivityPoint,
  ProgressOverview,
  ProgressRepository,
  WeakWordSummary,
} from "@/features/progress/progress.repository";
import { addDaysToDateKey, getLocalDateKey, getShortWeekdayLabel } from "@/features/shared/date";
import { getCurrentAuthSession, getInitialsFromName } from "@/features/shared/demo-auth";
import {
  calculateGoalPercent,
  calculateLevelInfo,
  computeAchievements,
  computeStreakDays,
  createEmptyLearningRecord,
  isLearningRecordDue,
  toWordProgress,
} from "@/features/shared/learning-rules";
import {
  getLastStorageError,
  getPersistedState,
  hydrateStorageIfNeeded,
  resetDemoState,
  subscribePersistedState,
  updatePersistedState,
} from "@/features/shared/storage";
import type {
  LearningLevel,
  LearningUnit,
  UserPreferences,
  VocabularyEntry,
} from "@/features/shared/types";
import { getVocabularyStoreSnapshot } from "@/features/vocabulary/vocabulary.loader";

function buildActivitySeries(
  activities: { dateKey: string; wordsCount: number; xpEarned: number }[],
  todayKey: string,
  days: number,
): ProgressActivityPoint[] {
  const byDate = new Map(activities.map((item) => [item.dateKey, item]));
  const result: ProgressActivityPoint[] = [];

  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const matched = byDate.get(dateKey);
    result.push({
      dateKey,
      day: getShortWeekdayLabel(dateKey),
      words: matched?.wordsCount ?? 0,
      xp: matched?.xpEarned ?? 0,
    });
  }

  return result;
}

const QUICK_LESSON_SIZE = 5;

export const mockProgressRepository: ProgressRepository = {
  getOverview(): ProgressOverview {
    const store = getVocabularyStoreSnapshot();
    const state = getPersistedState();
    const auth = getCurrentAuthSession();
    const todayKey = getLocalDateKey();
    const now = new Date();

    const totalXp = state.activities.reduce((sum, item) => sum + item.xpEarned, 0);
    const levelInfo = calculateLevelInfo(totalXp);
    const streakDays = computeStreakDays(state.activities, todayKey);

    const todayActivity = state.activities.find((item) => item.dateKey === todayKey);
    const completedTodayWords = todayActivity?.wordsCount ?? 0;
    const targetWords = state.preferences.dailyGoalWords;

    const totalEntries = store.entries.length;
    let learning = 0;
    let reviewing = 0;
    let mastered = 0;
    let due = 0;
    let newWords = 0;
    let saved = 0;

    const weakCandidates: WeakWordSummary[] = [];

    if (store.status === "ready") {
      for (const entry of store.entries) {
        const record = state.learningRecords[entry.id];
        const notebook = state.notebookRecords[entry.id] ?? null;
        if (notebook) saved += 1;

        if (!record || (record.reviewCount === 0 && record.correctCount === 0 && record.incorrectCount === 0)) {
          newWords += 1;
          continue;
        }

        if (isLearningRecordDue(record, now)) {
          due += 1;
        }

        if (record.status === "mastered") {
          mastered += 1;
        } else if (record.status === "reviewing") {
          reviewing += 1;
        } else {
          learning += 1;
        }

        if (record.incorrectCount > 0) {
          weakCandidates.push({
            item: {
              entry,
              progress: toWordProgress(record, Boolean(notebook), now),
              notebook,
            },
            incorrectCount: record.incorrectCount,
            correctCount: record.correctCount,
          });
        }
      }
    } else {
      // Before dataset finishes loading, still count persisted records accurately without crashing
      for (const [vocabId, record] of Object.entries(state.learningRecords)) {
        if (record.reviewCount === 0 && record.correctCount === 0) continue;
        if (isLearningRecordDue(record, now)) due += 1;
        if (record.status === "mastered") mastered += 1;
        else if (record.status === "reviewing") reviewing += 1;
        else learning += 1;
        void vocabId;
      }
      saved = Object.keys(state.notebookRecords).length;
    }

    const learned = Math.max(0, totalEntries - newWords);
    const remembered = reviewing + mastered;

    const computeLevelBreakdown = (
      level: LearningLevel | "unclassified",
      label: string,
      entries: readonly VocabularyEntry[],
    ): LevelProgressBreakdown => {
      let studiedCount = 0;
      let masteredCount = 0;
      for (const entry of entries) {
        const rec = state.learningRecords[entry.id];
        if (!rec || (rec.reviewCount === 0 && rec.correctCount === 0 && rec.incorrectCount === 0)) {
          continue;
        }
        studiedCount += 1;
        if (rec.status === "mastered") masteredCount += 1;
      }
      const total = entries.length;
      return {
        level,
        label,
        total,
        studied: studiedCount,
        mastered: masteredCount,
        percent: total > 0 ? Math.round((studiedCount / total) * 100) : 0,
      };
    };

    const levelProgress: LevelProgressBreakdown[] =
      store.status === "ready"
        ? [
            computeLevelBreakdown("A1", "Cấp độ A1", store.indexes.byLevel.get("A1") ?? []),
            computeLevelBreakdown("A2", "Cấp độ A2", store.indexes.byLevel.get("A2") ?? []),
            computeLevelBreakdown("B1", "Cấp độ B1", store.indexes.byLevel.get("B1") ?? []),
            computeLevelBreakdown("TOEIC", "Bộ sưu tập TOEIC", store.indexes.toeicCollection),
            computeLevelBreakdown(
              "unclassified",
              "Mở rộng / Chưa phân loại",
              store.indexes.byLevel.get("unclassified") ?? [],
            ),
          ]
        : [];

    weakCandidates.sort(
      (a, b) =>
        b.incorrectCount - a.incorrectCount || a.correctCount - b.correctCount,
    );

    const weeklyActivity = buildActivitySeries(state.activities, todayKey, 7);
    const recentActivities = buildActivitySeries(state.activities, todayKey, 14);

    const attempts = state.quizAttempts;
    const accuracies = attempts.map((a) =>
      a.totalQuestions > 0 ? Math.round((a.score / a.totalQuestions) * 100) : 0,
    );
    const averageAccuracy =
      accuracies.length > 0
        ? Math.round(accuracies.reduce((sum, val) => sum + val, 0) / accuracies.length)
        : 0;
    const bestAccuracy = accuracies.length > 0 ? Math.max(...accuracies) : 0;

    // Derive dynamic quick lesson from preferred level
    const preferredLevel = state.preferences.preferredLevel;
    const preferredPool =
      store.status === "ready"
        ? preferredLevel === "TOEIC"
          ? store.indexes.toeicCollection
          : store.indexes.byLevel.get(preferredLevel) ?? store.entries
        : [];
    const lessonPool = preferredPool.length > 0 ? preferredPool : store.entries;
    const unlearnedInLevel = lessonPool.filter((entry) => {
      const rec = state.learningRecords[entry.id];
      return (
        !rec ||
        (rec.status === "new" &&
          rec.reviewCount === 0 &&
          rec.correctCount === 0 &&
          rec.incorrectCount === 0)
      );
    });
    const quickWordIds = (unlearnedInLevel.length > 0 ? unlearnedInLevel : lessonPool)
      .slice(0, QUICK_LESSON_SIZE)
      .map((entry) => entry.id);

    const quickLessonId = `lesson-${preferredLevel.toLowerCase()}-daily`;
    const quickLessonKey = `${quickLessonId}:${todayKey}`;
    const completedToday = state.completedSessionIds.includes(quickLessonKey);

    const achievements = computeAchievements({
      rememberedCount: remembered,
      learnedCount: learned,
      streakDays,
      reviewEvents: state.reviewEvents,
      quizAttempts: state.quizAttempts,
      savedCount: saved,
    });

    const learnerName = auth.name || "Minh Anh";

    return {
      learnerName,
      learnerInitials: getInitialsFromName(learnerName),
      learnerEmail: auth.email,
      signedIn: auth.signedIn,
      preferences: state.preferences,
      levelInfo,
      streakDays,
      dailyGoal: {
        completedWords: completedTodayWords,
        targetWords,
        percent: calculateGoalPercent(completedTodayWords, targetWords),
      },
      wordCounts: {
        total: totalEntries,
        learned,
        remembered,
        learning,
        reviewing,
        mastered,
        due,
        newWords,
        saved,
      },
      levelProgress,
      weeklyActivity,
      recentActivities,
      achievements,
      activityLogs: state.activityLogs,
      reviewEvents: state.reviewEvents,
      sessionHistory: state.studySessionHistory,
      frequentlyIncorrectWords: weakCandidates.slice(0, 8),
      quizStats: {
        totalAttempts: attempts.length,
        averageAccuracy,
        bestAccuracy,
      },
      currentLesson: {
        id: quickLessonId,
        title: `Luyện nhanh ${preferredLevel}`,
        subtitle: `${preferredLevel} · ${QUICK_LESSON_SIZE} từ tiếp theo`,
        completedWords: completedToday ? QUICK_LESSON_SIZE : Math.min(QUICK_LESSON_SIZE, completedTodayWords),
        totalWords: QUICK_LESSON_SIZE,
        completedToday,
        wordIds: quickWordIds,
      },
    };
  },

  getLearningUnits(level: LearningLevel): LearningUnit[] {
    const store = getVocabularyStoreSnapshot();
    const state = getPersistedState();
    const entries =
      store.status === "ready"
        ? level === "TOEIC"
          ? store.indexes.toeicCollection
          : store.indexes.byLevel.get(level) ?? []
        : [];

    const chunkSize = Math.max(1, Math.ceil(entries.length / 3));
    const unitTitles: Record<LearningLevel, [string, string, string]> = {
      A1: ["Nền tảng giao tiếp A1", "Từ vựng đời sống A1", "Mở rộng cơ bản A1"],
      A2: ["Tình huống hằng ngày A2", "Du lịch & Dịch vụ A2", "Giao tiếp sơ cấp A2"],
      B1: ["Công việc & Học thuật B1", "Xã hội & Môi trường B1", "Tổng hợp trung cấp B1"],
      TOEIC: ["Công sở & Cuộc họp TOEIC", "Thương mại & Hợp đồng TOEIC", "Báo cáo & Email TOEIC"],
    };

    const titles = unitTitles[level];
    return titles.map((title, idx) => {
      const slice = entries.slice(idx * chunkSize, (idx + 1) * chunkSize);
      let completedCount = 0;
      for (const entry of slice) {
        const rec = state.learningRecords[entry.id] ?? createEmptyLearningRecord(entry.id, state.userId);
        if (rec.reviewCount > 0 || rec.correctCount > 0) {
          completedCount += 1;
        }
      }
      const totalCount = slice.length;
      const status: LearningUnit["status"] =
        totalCount > 0 && completedCount >= totalCount
          ? "completed"
          : completedCount > 0 || idx === 0
            ? "in-progress"
            : "locked";
      return {
        id: `${level.toLowerCase()}-unit-${idx + 1}`,
        title,
        lessons: Math.max(1, Math.ceil(totalCount / 25)),
        status,
        completedCount,
        totalCount,
      };
    });
  },

  updatePreferences(partial: Partial<UserPreferences>): UserPreferences {
    let nextPrefs: UserPreferences = getPersistedState().preferences;
    updatePersistedState((prev) => {
      nextPrefs = {
        ...prev.preferences,
        ...partial,
      };
      return {
        ...prev,
        preferences: nextPrefs,
      };
    });
    return nextPrefs;
  },

  resetDemoData(): void {
    resetDemoState();
  },

  subscribe(listener: () => void): () => void {
    return subscribePersistedState(listener);
  },

  hydrate(): void {
    hydrateStorageIfNeeded();
  },

  getStorageNotice(): string | null {
    return getLastStorageError();
  },
};
