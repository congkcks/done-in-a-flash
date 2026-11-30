import { addDaysToDateKey, getLocalDateKey } from "@/features/shared/date";
import type {
  Achievement,
  LearningActivity,
  LearningRecord,
  LearningStatus,
  MasteryStatus,
  LevelProgressInfo,
  QuizAttempt,
  ReviewEvent,
  ReviewRating,
  WordProgress,
} from "@/features/shared/types";

export const XP_PER_LEVEL = 350;
export const FLASHCARD_BASE_XP = 30;
export const FLASHCARD_XP_PER_REMEMBERED = 5;
export const QUICK_LESSON_REWARD_XP = 40;
export const QUIZ_XP_PER_CORRECT = 15;

const TEN_MINUTES_DAYS = 10 / (24 * 60);

export interface NextReviewScheduleResult {
  nextStatus: LearningStatus;
  nextReviewAt: string;
  correctCount: number;
  intervalLabel: string;
  xpEarned: number;
}

const REVIEW_RATING_META: Record<ReviewRating, { label: string; description: string; xp: number }> =
  {
    again: { label: "Again", description: "Học lại ngay (10 phút)", xp: 2 },
    hard: { label: "Hard", description: "Khó (1 ngày)", xp: 5 },
    good: { label: "Good", description: "Tốt (3+ ngày)", xp: 10 },
    easy: { label: "Easy", description: "Dễ (7+ ngày)", xp: 15 },
  };

export function getReviewRatingMeta(rating: ReviewRating) {
  return REVIEW_RATING_META[rating];
}

/**
 * Legacy-compatible deterministic spaced-repetition calculation.
 * Preserved for unit test compatibility and baseline schedule metadata.
 */
export function calculateNextReview(
  rating: ReviewRating,
  currentCorrectCount: number,
  now: Date = new Date(),
): NextReviewScheduleResult {
  const safeCorrect = Math.max(0, currentCorrectCount);

  if (rating === "again") {
    const nextDate = new Date(now.getTime() + 10 * 60_000);
    return {
      nextStatus: "due",
      nextReviewAt: nextDate.toISOString(),
      correctCount: 0,
      intervalLabel: "10 phút",
      xpEarned: REVIEW_RATING_META.again.xp,
    };
  }

  if (rating === "hard") {
    const nextDate = new Date(now.getTime() + 24 * 60 * 60_000);
    return {
      nextStatus: "learning",
      nextReviewAt: nextDate.toISOString(),
      correctCount: Math.max(1, safeCorrect),
      intervalLabel: "1 ngày",
      xpEarned: REVIEW_RATING_META.hard.xp,
    };
  }

  if (rating === "good") {
    const nextCorrect = safeCorrect + 1;
    const days = nextCorrect >= 3 ? 6 : 3;
    const nextDate = new Date(now.getTime() + days * 24 * 60 * 60_000);
    return {
      nextStatus: nextCorrect >= 2 ? "remembered" : "learning",
      nextReviewAt: nextDate.toISOString(),
      correctCount: nextCorrect,
      intervalLabel: `${days} ngày`,
      xpEarned: REVIEW_RATING_META.good.xp,
    };
  }

  const nextCorrect = safeCorrect + 1;
  const days = nextCorrect >= 3 ? 14 : 7;
  const nextDate = new Date(now.getTime() + days * 24 * 60 * 60_000);
  return {
    nextStatus: "remembered",
    nextReviewAt: nextDate.toISOString(),
    correctCount: nextCorrect,
    intervalLabel: `${days} ngày`,
    xpEarned: REVIEW_RATING_META.easy.xp,
  };
}

/**
 * Mastery criteria (explicit & deterministic):
 * - "new": never reviewed or studied (reviewCount === 0 && correctCount === 0)
 * - "mastered": consecutiveSuccesses >= 3 AND intervalDays >= 14
 * - "reviewing": consecutiveSuccesses >= 2 AND intervalDays >= 3
 * - "learning": otherwise once studied
 */
export function deriveMasteryStatus(params: {
  reviewCount: number;
  correctCount: number;
  consecutiveSuccesses: number;
  intervalDays: number;
}): MasteryStatus {
  if (params.reviewCount === 0 && params.correctCount === 0) {
    return "new";
  }
  if (params.consecutiveSuccesses >= 3 && params.intervalDays >= 14) {
    return "mastered";
  }
  if (params.consecutiveSuccesses >= 2 && params.intervalDays >= 3) {
    return "reviewing";
  }
  return "learning";
}

export function createEmptyLearningRecord(vocabularyId: string, userId: string): LearningRecord {
  return {
    vocabularyId,
    userId,
    status: "new",
    firstStudiedAt: null,
    lastReviewedAt: null,
    nextReviewAt: null,
    reviewCount: 0,
    correctCount: 0,
    incorrectCount: 0,
    intervalDays: 0,
    consecutiveSuccesses: 0,
    lastRating: null,
  };
}

export interface ScheduledLearningResult {
  record: LearningRecord;
  intervalLabel: string;
  xpEarned: number;
}

/**
 * Pure deterministic spaced-repetition scheduler for LearningRecord.
 * Policy:
 * - Again: retry after 10 minutes; resets consecutiveSuccesses to 0; increments incorrectCount.
 * - Hard: review after 1 day; keeps streak at least 1; increments correctCount.
 * - Good: first success -> 3 days; subsequent -> max(6, round(prevInterval * 2)) days (capped at 90).
 * - Easy: first success -> 7 days; subsequent -> max(14, round(prevInterval * 2.5)) days (capped at 120).
 */
export function scheduleLearningReview(
  existing: LearningRecord,
  rating: ReviewRating,
  now: Date = new Date(),
): ScheduledLearningResult {
  const nowIso = now.toISOString();
  const firstStudiedAt = existing.firstStudiedAt ?? nowIso;
  const reviewCount = existing.reviewCount + 1;

  if (rating === "again") {
    const nextReviewAt = new Date(now.getTime() + 10 * 60_000).toISOString();
    const record: LearningRecord = {
      ...existing,
      status: "learning",
      firstStudiedAt,
      lastReviewedAt: nowIso,
      nextReviewAt,
      reviewCount,
      incorrectCount: existing.incorrectCount + 1,
      intervalDays: TEN_MINUTES_DAYS,
      consecutiveSuccesses: 0,
      lastRating: rating,
    };
    return {
      record,
      intervalLabel: "10 phút",
      xpEarned: REVIEW_RATING_META.again.xp,
    };
  }

  let intervalDays: number;
  let consecutiveSuccesses: number;

  if (rating === "hard") {
    intervalDays = 1;
    consecutiveSuccesses = Math.max(1, existing.consecutiveSuccesses);
  } else if (rating === "good") {
    consecutiveSuccesses = existing.consecutiveSuccesses + 1;
    intervalDays =
      existing.consecutiveSuccesses === 0 || existing.intervalDays < 1
        ? 3
        : Math.min(90, Math.max(6, Math.round(existing.intervalDays * 2)));
  } else {
    consecutiveSuccesses = existing.consecutiveSuccesses + 1;
    intervalDays =
      existing.consecutiveSuccesses === 0 || existing.intervalDays < 1
        ? 7
        : Math.min(120, Math.max(14, Math.round(existing.intervalDays * 2.5)));
  }

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60_000).toISOString();
  const correctCount = existing.correctCount + 1;
  const status = deriveMasteryStatus({
    reviewCount,
    correctCount,
    consecutiveSuccesses,
    intervalDays,
  });

  return {
    record: {
      ...existing,
      status,
      firstStudiedAt,
      lastReviewedAt: nowIso,
      nextReviewAt,
      reviewCount,
      correctCount,
      intervalDays,
      consecutiveSuccesses,
      lastRating: rating,
    },
    intervalLabel: `${intervalDays} ngày`,
    xpEarned: REVIEW_RATING_META[rating].xp,
  };
}

/**
 * Explicit quiz-to-SRS policy:
 * - Quiz attempts update correctness counters and surface weak words immediately for review.
 * - Correct quiz answers mark unstudied words as "learning" (3-day initial review) without
 *   artificially advancing established flashcard intervals.
 * - Incorrect quiz answers increment incorrectCount, reset consecutiveSuccesses, and schedule
 *   an immediate review (nextReviewAt = now).
 */
export function applyQuizAnswerToLearningRecord(
  existing: LearningRecord,
  isCorrect: boolean,
  now: Date = new Date(),
): LearningRecord {
  const nowIso = now.toISOString();
  const firstStudiedAt = existing.firstStudiedAt ?? nowIso;

  if (isCorrect) {
    const nextCorrect = existing.correctCount + 1;
    const nextInterval = existing.intervalDays > 0 ? existing.intervalDays : 3;
    const nextReviewAt =
      existing.nextReviewAt ?? new Date(now.getTime() + nextInterval * 24 * 60 * 60_000).toISOString();
    const nextStatus: MasteryStatus =
      existing.status === "new" ? "learning" : existing.status;

    return {
      ...existing,
      status: nextStatus,
      firstStudiedAt,
      lastReviewedAt: nowIso,
      nextReviewAt,
      correctCount: nextCorrect,
      intervalDays: nextInterval,
    };
  }

  return {
    ...existing,
    status: "learning",
    firstStudiedAt,
    lastReviewedAt: nowIso,
    nextReviewAt: nowIso,
    incorrectCount: existing.incorrectCount + 1,
    consecutiveSuccesses: 0,
    intervalDays: 0,
  };
}

export function isLearningRecordDue(record: LearningRecord, now: Date = new Date()): boolean {
  if (!record.nextReviewAt) return false;
  const dueTime = new Date(record.nextReviewAt).getTime();
  return Number.isFinite(dueTime) && dueTime <= now.getTime();
}

export function isWordDue(progress: Pick<WordProgress, "status" | "nextReviewAt" | "isDue">, now: Date = new Date()): boolean {
  if (progress.status === "due") return true;
  if (!progress.nextReviewAt) return false;
  const dueTime = new Date(progress.nextReviewAt).getTime();
  return Number.isFinite(dueTime) && dueTime <= now.getTime();
}

export function toWordProgress(
  record: LearningRecord,
  saved: boolean,
  now: Date = new Date(),
): WordProgress {
  const isDue = isLearningRecordDue(record, now);
  const displayStatus: LearningStatus = isDue ? "due" : record.status;

  return {
    wordId: record.vocabularyId,
    status: displayStatus,
    masteryStatus: record.status,
    isDue,
    saved,
    firstStudiedAt: record.firstStudiedAt,
    lastReviewedAt: record.lastReviewedAt,
    nextReviewAt: record.nextReviewAt,
    reviewCount: record.reviewCount,
    correctCount: record.correctCount,
    incorrectCount: record.incorrectCount,
    intervalDays: record.intervalDays,
    consecutiveSuccesses: record.consecutiveSuccesses,
    lastRating: record.lastRating,
  };
}

export function calculateLevelInfo(totalXp: number): LevelProgressInfo {
  const safeXp = Math.max(0, Math.round(totalXp));
  const level = 1 + Math.floor(safeXp / XP_PER_LEVEL);
  const currentLevelStart = (level - 1) * XP_PER_LEVEL;
  const nextLevelXp = level * XP_PER_LEVEL;
  const currentLevelXp = safeXp - currentLevelStart;
  const xpToNextLevel = nextLevelXp - safeXp;
  const progressPercent = Math.min(100, Math.round((currentLevelXp / XP_PER_LEVEL) * 100));

  return {
    level,
    totalXp: safeXp,
    currentLevelXp,
    nextLevelXp,
    xpToNextLevel,
    progressPercent,
  };
}

export function calculateGoalPercent(completedWords: number, targetWords: number): number {
  if (targetWords <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, completedWords) / targetWords) * 100));
}

export function calculateFlashcardSessionXp(
  rememberedCount: number,
  alreadyClaimed: boolean,
): number {
  if (alreadyClaimed || rememberedCount <= 0) return 0;
  return FLASHCARD_BASE_XP + rememberedCount * FLASHCARD_XP_PER_REMEMBERED;
}

export function calculateQuizScore(
  correctCount: number,
  totalQuestions: number,
): { score: number; accuracyPercent: number; xpEarned: number } {
  const safeTotal = Math.max(0, totalQuestions);
  const safeCorrect = Math.min(safeTotal, Math.max(0, correctCount));
  const accuracyPercent = safeTotal === 0 ? 0 : Math.round((safeCorrect / safeTotal) * 100);
  const xpEarned = safeCorrect * QUIZ_XP_PER_CORRECT + (accuracyPercent >= 80 && safeTotal > 0 ? 20 : 0);
  return { score: safeCorrect, accuracyPercent, xpEarned };
}

export function computeStreakDays(
  activities: LearningActivity[],
  todayKey: string = getLocalDateKey(),
): number {
  const activeDates = new Set(
    activities
      .filter((item) => item.wordsCount > 0 || item.sessionsCount > 0)
      .map((item) => item.dateKey),
  );

  // If user hasn't studied yet today, streak continues from yesterday if active yesterday.
  let cursor = activeDates.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
  let streak = 0;

  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  return streak;
}

export function computeAchievements(params: {
  rememberedCount: number;
  learnedCount: number;
  streakDays: number;
  reviewEvents: ReviewEvent[];
  quizAttempts: QuizAttempt[];
  savedCount: number;
}): Achievement[] {
  const { rememberedCount, learnedCount, streakDays, reviewEvents, quizAttempts, savedCount } =
    params;
  const highAccuracyQuizCount = quizAttempts.filter(
    (attempt) => attempt.totalQuestions > 0 && attempt.score / attempt.totalQuestions >= 0.8,
  ).length;

  return [
    {
      id: "first-10-words",
      title: "Khởi động vững vàng",
      description: "Học ít nhất 10 từ vựng trong hệ thống.",
      target: 10,
      current: Math.min(10, learnedCount),
      unlocked: learnedCount >= 10,
      category: "words",
    },
    {
      id: "remember-15-words",
      title: "Trí nhớ bền bỉ",
      description: "Đạt trạng thái Đang ôn tập hoặc Thành thạo cho 15 từ vựng.",
      target: 15,
      current: Math.min(15, rememberedCount),
      unlocked: rememberedCount >= 15,
      category: "words",
    },
    {
      id: "streak-7-days",
      title: "Chuỗi 7 ngày liên tiếp",
      description: "Duy trì thói quen học từ vựng suốt 7 ngày.",
      target: 7,
      current: Math.min(7, streakDays),
      unlocked: streakDays >= 7,
      category: "streak",
    },
    {
      id: "review-master",
      title: "Chuyên gia ôn tập",
      description: "Hoàn thành 10 lượt đánh giá ôn tập ngắt quãng.",
      target: 10,
      current: Math.min(10, reviewEvents.length),
      unlocked: reviewEvents.length >= 10,
      category: "review",
    },
    {
      id: "quiz-sharpshooter",
      title: "Chinh phục Quiz",
      description: "Đạt từ 80% trở lên trong một bài kiểm tra Quiz.",
      target: 1,
      current: Math.min(1, highAccuracyQuizCount),
      unlocked: highAccuracyQuizCount >= 1,
      category: "quiz",
    },
    {
      id: "notebook-collector",
      title: "Sổ tay chăm chỉ",
      description: "Lưu ít nhất 5 từ vựng quan trọng vào sổ tay.",
      target: 5,
      current: Math.min(5, savedCount),
      unlocked: savedCount >= 5,
      category: "words",
    },
  ];
}
