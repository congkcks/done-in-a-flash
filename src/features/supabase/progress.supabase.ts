import type {
  LevelProgressBreakdown,
  ProgressActivityPoint,
  ProgressOverview,
  ProgressRepository,
  WeakWordSummary,
} from "@/features/progress/progress.repository";
import { addDaysToDateKey, getLocalDateKey, getShortWeekdayLabel } from "@/features/shared/date";
import { getInitialsFromName } from "@/features/shared/demo-auth";
import {
  calculateGoalPercent,
  calculateLevelInfo,
  computeAchievements,
  computeStreakDays,
  createEmptyLearningRecord,
  isLearningRecordDue,
  toWordProgress,
} from "@/features/shared/learning-rules";
import type {
  LearningLevel,
  LearningUnit,
  UserPreferences,
  VocabularyEntry,
} from "@/features/shared/types";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import { updateSupabasePreferences } from "@/features/supabase/profile.supabase";
import {
  getCloudSnapshot,
  subscribeCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/supabase/sync.service";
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

export function createSupabaseProgressRepository(
  getClient: () => TypedSupabaseClient | null,
): ProgressRepository {
  return {
    getOverview(): ProgressOverview {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
      const todayKey = getLocalDateKey();
      const now = new Date();

      const totalXp = snap.activities.reduce((sum, item) => sum + item.xpEarned, 0);
      const levelInfo = calculateLevelInfo(totalXp);
      const streakDays = computeStreakDays(snap.activities, todayKey);

      const todayActivity = snap.activities.find((item) => item.dateKey === todayKey);
      const completedTodayWords = todayActivity?.wordsCount ?? 0;
      const targetWords = snap.preferences.dailyNewWordsGoal;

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
          const record = snap.learningRecords[entry.id];
          const notebook = snap.notebookRecords[entry.id] ?? null;
          if (notebook) saved += 1;

          if (
            !record ||
            (record.reviewCount === 0 && record.correctCount === 0 && record.incorrectCount === 0)
          ) {
            newWords += 1;
            continue;
          }

          if (isLearningRecordDue(record, now)) due += 1;
          if (record.status === "mastered") mastered += 1;
          else if (record.status === "reviewing") reviewing += 1;
          else learning += 1;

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
          const rec = snap.learningRecords[entry.id];
          if (
            !rec ||
            (rec.reviewCount === 0 && rec.correctCount === 0 && rec.incorrectCount === 0)
          ) {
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
        (a, b) => b.incorrectCount - a.incorrectCount || a.correctCount - b.correctCount,
      );

      const weeklyActivity = buildActivitySeries(snap.activities, todayKey, 7);
      const recentActivities = buildActivitySeries(snap.activities, todayKey, 14);

      const attempts = snap.quizAttempts;
      const accuracies = attempts.map((a) =>
        a.totalQuestions > 0 ? Math.round((a.score / a.totalQuestions) * 100) : 0,
      );
      const averageAccuracy =
        accuracies.length > 0
          ? Math.round(accuracies.reduce((sum, val) => sum + val, 0) / accuracies.length)
          : 0;
      const bestAccuracy = accuracies.length > 0 ? Math.max(...accuracies) : 0;

      const preferredLevel = snap.profile.englishLevel;
      const preferredPool =
        store.status === "ready"
          ? preferredLevel === "TOEIC"
            ? store.indexes.toeicCollection
            : store.indexes.byLevel.get(preferredLevel) ?? store.entries
          : [];
      const lessonPool = preferredPool.length > 0 ? preferredPool : store.entries;
      const unlearnedInLevel = lessonPool.filter((entry) => {
        const rec = snap.learningRecords[entry.id];
        return !rec || (rec.reviewCount === 0 && rec.correctCount === 0);
      });
      const quickWordIds = (unlearnedInLevel.length > 0 ? unlearnedInLevel : lessonPool)
        .slice(0, QUICK_LESSON_SIZE)
        .map((entry) => entry.id);

      const quickLessonId = `lesson-${preferredLevel.toLowerCase()}-daily`;
      const quickLessonKey = `${quickLessonId}:${todayKey}`;
      const completedToday = snap.completedSessionIds.includes(quickLessonKey);

      const achievements = computeAchievements({
        rememberedCount: remembered,
        learnedCount: learned,
        streakDays,
        reviewEvents: snap.reviewEvents,
        quizAttempts: snap.quizAttempts,
        savedCount: saved,
      });

      const learnerName = snap.profile.displayName || "Học viên VocabUp";

      return {
        learnerName,
        learnerInitials: getInitialsFromName(learnerName),
        learnerEmail: snap.email,
        signedIn: Boolean(snap.userId),
        preferences: {
          dailyGoalWords: snap.preferences.dailyNewWordsGoal,
          preferredLevel: snap.profile.englishLevel,
          accent: snap.preferences.pronunciationAccent,
          defaultSessionSize: 10,
        },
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
        activityLogs: snap.activityLogs,
        reviewEvents: snap.reviewEvents,
        sessionHistory: snap.studySessionHistory,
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
          completedWords: completedToday
            ? QUICK_LESSON_SIZE
            : Math.min(QUICK_LESSON_SIZE, completedTodayWords),
          totalWords: QUICK_LESSON_SIZE,
          completedToday,
          wordIds: quickWordIds,
        },
      };
    },

    getLearningUnits(level: LearningLevel): LearningUnit[] {
      const store = getVocabularyStoreSnapshot();
      const snap = getCloudSnapshot();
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

      return unitTitles[level].map((title, idx) => {
        const slice = entries.slice(idx * chunkSize, (idx + 1) * chunkSize);
        let completedCount = 0;
        for (const entry of slice) {
          const rec =
            snap.learningRecords[entry.id] ?? createEmptyLearningRecord(entry.id, snap.userId);
          if (rec.reviewCount > 0 || rec.correctCount > 0) completedCount += 1;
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
      const client = getClient();
      const snap = getCloudSnapshot();
      if (client) {
        void updateSupabasePreferences(client, {
          ...(partial.dailyGoalWords !== undefined
            ? { dailyNewWordsGoal: partial.dailyGoalWords }
            : {}),
          ...(partial.accent !== undefined ? { pronunciationAccent: partial.accent } : {}),
        });
      }
      return {
        dailyGoalWords: partial.dailyGoalWords ?? snap.preferences.dailyNewWordsGoal,
        preferredLevel: partial.preferredLevel ?? snap.profile.englishLevel,
        accent: partial.accent ?? snap.preferences.pronunciationAccent,
        defaultSessionSize: partial.defaultSessionSize ?? 10,
      };
    },

    resetDemoData(): void {
      const client = getClient();
      const userId = getCloudSnapshot().userId;
      updateCloudSnapshot((prev) => ({
        ...prev,
        learningRecords: {},
        notebookRecords: {},
        activeFlashcardSession: null,
        studySessionHistory: [],
        completedSessionIds: [],
        reviewEvents: [],
        quizAttempts: [],
        activities: [],
        activityLogs: [],
      }));

      if (client && userId) {
        void Promise.all([
          client.from("learning_records").delete().eq("user_id", userId),
          client.from("learning_events").delete().eq("user_id", userId),
          client.from("notebook_collection_items").delete().eq("user_id", userId),
          client.from("notebook_entries").delete().eq("user_id", userId),
          client.from("study_sessions").delete().eq("user_id", userId),
          client.from("quiz_attempts").delete().eq("user_id", userId),
          client.from("daily_activity").delete().eq("user_id", userId),
          client.from("user_achievements").delete().eq("user_id", userId),
        ]);
      }
    },

    subscribe(listener: () => void): () => void {
      return subscribeCloudSnapshot(listener);
    },

    hydrate(): void {
      // Handled asynchronously on auth session hydration via sync.service
    },

    getStorageNotice(): string | null {
      const snap = getCloudSnapshot();
      if (snap.syncStatus === "pending" && snap.pendingCount > 0) {
        return `Có ${snap.pendingCount} thay đổi đang chờ đồng bộ lên Supabase.`;
      }
      if (snap.syncStatus === "error" && snap.lastError) {
        return `Lỗi đồng bộ Supabase: ${snap.lastError}`;
      }
      return null;
    },
  };
}
