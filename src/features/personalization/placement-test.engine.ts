import type {
  LearningPurpose,
  PlacementAnswerEntry,
  PlacementQuestionItem,
  PlacementTestResult,
  TargetExam,
} from "@/features/personalization/personalization.types";
import type { QuizRepository } from "@/features/quiz/quiz.repository";
import type { LearningLevel, QuizQuestionKind, VocabularyEntry } from "@/features/shared/types";

const LEVEL_RANK: Record<LearningLevel, number> = {
  A1: 0,
  A2: 1,
  B1: 2,
  TOEIC: 3,
};

export function compareLearningLevels(a: LearningLevel, b: LearningLevel): number {
  return LEVEL_RANK[a] - LEVEL_RANK[b];
}

/**
 * Recommends a target level strictly higher than `currentLevel` when available.
 */
export function suggestTargetLevel(
  currentLevel: LearningLevel,
  options?: { learningPurpose?: LearningPurpose; targetExam?: TargetExam },
): LearningLevel {
  if (
    (options?.learningPurpose === "toeic" || options?.targetExam === "toeic") &&
    currentLevel !== "TOEIC"
  ) {
    return "TOEIC";
  }
  switch (currentLevel) {
    case "A1":
      return "A2";
    case "A2":
      return "B1";
    case "B1":
      return "TOEIC";
    case "TOEIC":
      return "TOEIC";
  }
}

export function collectPlacementKnownWordIds(
  placementHistory: readonly PlacementTestResult[],
): Set<string> {
  const known = new Set<string>();
  for (const attempt of placementHistory) {
    for (const item of attempt.answeredItems ?? []) {
      if (item.isCorrect && item.vocabularyId) {
        known.add(item.vocabularyId);
      }
    }
  }
  return known;
}

export const PLACEMENT_DISCLAIMER =
  "Kết quả này là trình độ từ vựng ước lượng dựa trên bộ dữ liệu VocabUp (A1–B1), không phải chứng chỉ CEFR chính thức.";

const PLACEMENT_KINDS: QuizQuestionKind[] = [
  "multiple-choice",
  "vi-to-en",
  "en-definition",
  "context-choice",
];

/**
 * Generates a balanced placement question bank across A1, A2, and B1 using the existing QuizRepository.
 */
export function generatePlacementQuestionBank(
  quizRepo: Pick<QuizRepository, "generateQuiz">,
  entries: readonly VocabularyEntry[],
  seed = 20261130,
): Record<"A1" | "A2" | "B1", PlacementQuestionItem[]> {
  const levels: Array<"A1" | "A2" | "B1"> = ["A1", "A2", "B1"];
  const bank: Record<"A1" | "A2" | "B1", PlacementQuestionItem[]> = {
    A1: [],
    A2: [],
    B1: [],
  };

  for (let i = 0; i < levels.length; i += 1) {
    const lvl = levels[i]!;
    const levelWordIds = entries.filter((e) => e.level === lvl).slice(0, 60).map((e) => e.id);
    const generated = quizRepo.generateQuiz({
      source: lvl,
      wordIds: levelWordIds,
      kinds: PLACEMENT_KINDS,
      count: 8,
      seed: seed + i * 97,
    });
    bank[lvl] = generated.questions.map((question) => ({
      question,
      targetLevel: lvl,
    }));
  }

  return bank;
}

/**
 * Selects the next adaptive placement question based on prior answers:
 * - Starts at A2 to probe mid-level comprehension
 * - Moves up to B1 on correct answers, down to A1 on consecutive misses
 */
export function selectNextPlacementQuestion(
  bank: Record<"A1" | "A2" | "B1", PlacementQuestionItem[]>,
  answered: readonly PlacementAnswerEntry[],
  totalLimit = 9,
): PlacementQuestionItem | null {
  if (answered.length >= totalLimit) return null;

  const usedIds = new Set(answered.map((a) => a.questionId));
  let desiredLevel: "A1" | "A2" | "B1" = "A2";

  if (answered.length > 0) {
    const last = answered[answered.length - 1]!;
    const correctSoFar = answered.filter((a) => a.isCorrect).length;
    const accuracy = correctSoFar / answered.length;

    if (last.isCorrect && accuracy >= 0.65) {
      desiredLevel = last.targetLevel === "A1" ? "A2" : "B1";
    } else if (!last.isCorrect && accuracy < 0.5) {
      desiredLevel = last.targetLevel === "B1" ? "A2" : "A1";
    } else {
      desiredLevel = last.targetLevel;
    }
  }

  const fallbackOrder: Array<"A1" | "A2" | "B1"> =
    desiredLevel === "B1"
      ? ["B1", "A2", "A1"]
      : desiredLevel === "A1"
        ? ["A1", "A2", "B1"]
        : ["A2", "B1", "A1"];

  for (const lvl of fallbackOrder) {
    const candidate = bank[lvl].find((item) => !usedIds.has(item.question.id));
    if (candidate) return candidate;
  }

  return null;
}

/**
 * Evaluates placement test answers into an estimated A1 / A2 / B1 vocabulary level.
 * Never infers B2, C1, or C2 from this dataset.
 */
export function evaluatePlacementTest(
  answers: readonly PlacementAnswerEntry[],
  now: Date = new Date(),
): PlacementTestResult {
  const breakdownByLevel: PlacementTestResult["breakdownByLevel"] = {
    A1: { correct: 0, total: 0, accuracyPercent: 0 },
    A2: { correct: 0, total: 0, accuracyPercent: 0 },
    B1: { correct: 0, total: 0, accuracyPercent: 0 },
  };

  let totalCorrect = 0;
  let weightedScore = 0;
  let maxWeightedScore = 0;
  const levelWeight: Record<"A1" | "A2" | "B1", number> = { A1: 1, A2: 1.5, B1: 2 };

  for (const ans of answers) {
    const bucket = breakdownByLevel[ans.targetLevel];
    bucket.total += 1;
    maxWeightedScore += levelWeight[ans.targetLevel];
    if (ans.isCorrect) {
      bucket.correct += 1;
      totalCorrect += 1;
      weightedScore += levelWeight[ans.targetLevel];
    }
  }

  for (const lvl of ["A1", "A2", "B1"] as const) {
    const b = breakdownByLevel[lvl];
    b.accuracyPercent = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
  }

  const totalQuestions = answers.length;
  const accuracyPercent = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const weightedRatio = maxWeightedScore > 0 ? weightedScore / maxWeightedScore : 0;

  let estimatedLevel: "A1" | "A2" | "B1" = "A1";
  if (
    weightedRatio >= 0.72 &&
    (breakdownByLevel.B1.total === 0 || breakdownByLevel.B1.accuracyPercent >= 50)
  ) {
    estimatedLevel = "B1";
  } else if (weightedRatio >= 0.45) {
    estimatedLevel = "A2";
  }

  return {
    id: `placement-${now.getTime()}`,
    estimatedLevel,
    recommendedTargetLevel: suggestTargetLevel(estimatedLevel),
    score: totalCorrect,
    totalQuestions,
    accuracyPercent,
    breakdownByLevel,
    answeredItems: answers.map((ans) => ({
      vocabularyId: ans.vocabularyId,
      targetLevel: ans.targetLevel,
      isCorrect: ans.isCorrect,
    })),
    disclaimer: PLACEMENT_DISCLAIMER,
    completedAt: now.toISOString(),
  };
}
