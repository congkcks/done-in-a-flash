import { describe, expect, it } from "vitest";

import { getLocalDateKey } from "@/features/shared/date";
import {
  applyQuizAnswerToLearningRecord,
  calculateFlashcardSessionXp,
  calculateGoalPercent,
  calculateLevelInfo,
  calculateNextReview,
  calculateQuizScore,
  computeStreakDays,
  createEmptyLearningRecord,
  isLearningRecordDue,
  scheduleLearningReview,
} from "@/features/shared/learning-rules";

describe("learning rules", () => {
  it("calculates deterministic spaced repetition intervals for all 4 ratings", () => {
    const fixedNow = new Date("2026-11-27T10:00:00.000Z");

    const again = calculateNextReview("again", 2, fixedNow);
    expect(again.nextStatus).toBe("due");
    expect(again.correctCount).toBe(0);
    expect(again.intervalLabel).toBe("10 phút");
    expect(again.nextReviewAt).toBe("2026-11-27T10:10:00.000Z");

    const hard = calculateNextReview("hard", 1, fixedNow);
    expect(hard.nextStatus).toBe("learning");
    expect(hard.intervalLabel).toBe("1 ngày");
    expect(hard.nextReviewAt).toBe("2026-11-28T10:00:00.000Z");

    const goodFirst = calculateNextReview("good", 0, fixedNow);
    expect(goodFirst.nextStatus).toBe("learning");
    expect(goodFirst.correctCount).toBe(1);
    expect(goodFirst.intervalLabel).toBe("3 ngày");
    expect(goodFirst.nextReviewAt).toBe("2026-11-30T10:00:00.000Z");

    const goodMastered = calculateNextReview("good", 2, fixedNow);
    expect(goodMastered.nextStatus).toBe("remembered");
    expect(goodMastered.intervalLabel).toBe("6 ngày");

    const easy = calculateNextReview("easy", 0, fixedNow);
    expect(easy.nextStatus).toBe("remembered");
    expect(easy.intervalLabel).toBe("7 ngày");
    expect(easy.nextReviewAt).toBe("2026-12-04T10:00:00.000Z");
  });

  it("schedules LearningRecord intervals, mastery progression, and quiz reinforcement with an injectable clock", () => {
    const t0 = new Date("2026-11-27T10:00:00.000Z");
    const initial = createEmptyLearningRecord("word_000001", "guest-local");
    expect(initial.status).toBe("new");

    // Good first -> 3 days (learning)
    const r1 = scheduleLearningReview(initial, "good", t0);
    expect(r1.record.status).toBe("learning");
    expect(r1.record.intervalDays).toBe(3);
    expect(r1.record.consecutiveSuccesses).toBe(1);
    expect(isLearningRecordDue(r1.record, t0)).toBe(false);

    // Good second at +3d -> 6 days (reviewing)
    const t1 = new Date("2026-11-30T10:00:00.000Z");
    expect(isLearningRecordDue(r1.record, t1)).toBe(true);
    const r2 = scheduleLearningReview(r1.record, "good", t1);
    expect(r2.record.status).toBe("reviewing");
    expect(r2.record.intervalDays).toBe(6);

    // Easy third -> 15 days (mastered: consecutiveSuccesses >= 3 && intervalDays >= 14)
    const t2 = new Date("2026-12-06T10:00:00.000Z");
    const r3 = scheduleLearningReview(r2.record, "easy", t2);
    expect(r3.record.status).toBe("mastered");
    expect(r3.record.intervalDays).toBeGreaterThanOrEqual(14);

    // Quiz wrong answer surfaces weak word immediately without deleting history
    const t3 = new Date("2026-12-07T10:00:00.000Z");
    const afterWrongQuiz = applyQuizAnswerToLearningRecord(r3.record, false, t3);
    expect(afterWrongQuiz.incorrectCount).toBe(1);
    expect(afterWrongQuiz.consecutiveSuccesses).toBe(0);
    expect(isLearningRecordDue(afterWrongQuiz, t3)).toBe(true);
  });

  it("derives level and XP progress accurately", () => {
    const level8 = calculateLevelInfo(2480);
    expect(level8.level).toBe(8);
    expect(level8.currentLevelXp).toBe(30);
    expect(level8.nextLevelXp).toBe(2800);
    expect(level8.xpToNextLevel).toBe(320);
  });

  it("prevents flashcard completion XP when no cards are remembered or already claimed", () => {
    expect(calculateFlashcardSessionXp(0, false)).toBe(0);
    expect(calculateFlashcardSessionXp(4, true)).toBe(0);
    expect(calculateFlashcardSessionXp(4, false)).toBe(50);
  });

  it("computes quiz score, accuracy and bonus XP", () => {
    expect(calculateQuizScore(4, 5)).toEqual({
      score: 4,
      accuracyPercent: 80,
      xpEarned: 80,
    });
    expect(calculateQuizScore(2, 5)).toEqual({
      score: 2,
      accuracyPercent: 40,
      xpEarned: 30,
    });
  });

  it("computes daily streak from activity dates", () => {
    const streak = computeStreakDays(
      [
        { dateKey: "2026-11-24", wordsCount: 5, xpEarned: 50, sessionsCount: 1 },
        { dateKey: "2026-11-25", wordsCount: 8, xpEarned: 80, sessionsCount: 1 },
        { dateKey: "2026-11-26", wordsCount: 6, xpEarned: 60, sessionsCount: 1 },
        { dateKey: "2026-11-27", wordsCount: 4, xpEarned: 40, sessionsCount: 1 },
      ],
      "2026-11-27",
    );
    expect(streak).toBe(4);
  });

  it("caps daily goal percentage at 100% and formats local date key", () => {
    expect(calculateGoalPercent(14, 10)).toBe(100);
    const localDate = new Date(2026, 10, 27, 23, 55, 0);
    expect(getLocalDateKey(localDate)).toBe("2026-11-27");
  });
});
