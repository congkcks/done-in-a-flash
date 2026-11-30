import type {
  AdaptiveQuizPlan,
  PersonalizationPreferences,
  UserProfile,
} from "@/features/personalization/personalization.types";
import { rankVocabularyRecommendations } from "@/features/personalization/recommendation.engine";
import type {
  LearningLevel,
  LearningRecord,
  NotebookRecord,
  QuizAttempt,
  QuizQuestionKind,
  VocabularyEntry,
} from "@/features/shared/types";

const LEVEL_LADDER: LearningLevel[] = ["A1", "A2", "B1", "TOEIC"];

const ALL_ADAPTIVE_KINDS: QuizQuestionKind[] = [
  "multiple-choice",
  "vi-to-en",
  "en-definition",
  "fill-blank",
  "context-choice",
  "synonym",
  "antonym",
  "word-form",
  "matching",
];

function adjustDifficultyLevel(
  currentLevel: LearningLevel,
  targetLevel: LearningLevel,
  attempts: readonly QuizAttempt[],
): { level: LearningLevel; reason: string } {
  if (attempts.length === 0) {
    return {
      level: currentLevel,
      reason: `Bắt đầu từ trình độ ${currentLevel} hiện tại của bạn.`,
    };
  }

  const recent = attempts.slice(0, 3);
  const avgAccuracy =
    recent.reduce((sum, a) => sum + a.accuracyPercent, 0) / Math.max(1, recent.length);

  const curIdx = LEVEL_LADDER.indexOf(currentLevel);
  const tgtIdx = LEVEL_LADDER.indexOf(targetLevel);

  if (avgAccuracy >= 82 && curIdx < tgtIdx) {
    const nextLevel = LEVEL_LADDER[curIdx + 1] ?? currentLevel;
    return {
      level: nextLevel,
      reason: `Độ chính xác gần đây đạt ${Math.round(avgAccuracy)}% — tăng độ khó lên ${nextLevel}.`,
    };
  }

  if (avgAccuracy < 55 && curIdx > 0) {
    const prevLevel = LEVEL_LADDER[curIdx - 1] ?? currentLevel;
    return {
      level: prevLevel,
      reason: `Độ chính xác gần đây ở mức ${Math.round(avgAccuracy)}% — củng cố nền tảng ${prevLevel}.`,
    };
  }

  return {
    level: currentLevel,
    reason: `Duy trì trình độ ${currentLevel} kết hợp ôn từ hay sai (TB ${Math.round(avgAccuracy)}%).`,
  };
}

function rankWeakQuestionKinds(attempts: readonly QuizAttempt[]): QuizQuestionKind[] {
  const stats = new Map<QuizQuestionKind, { correct: number; total: number }>();
  for (const kind of ALL_ADAPTIVE_KINDS) {
    stats.set(kind, { correct: 0, total: 0 });
  }

  for (const attempt of attempts.slice(0, 10)) {
    for (const ans of attempt.answers) {
      if (ans.skipped) continue;
      const bucket = stats.get(ans.kind);
      if (!bucket) continue;
      bucket.total += 1;
      if (ans.isCorrect) bucket.correct += 1;
    }
  }

  return [...ALL_ADAPTIVE_KINDS].sort((a, b) => {
    const sa = stats.get(a)!;
    const sb = stats.get(b)!;
    const accA = sa.total > 0 ? sa.correct / sa.total : 0.75;
    const accB = sb.total > 0 ? sb.correct / sb.total : 0.75;
    return accA - accB;
  });
}

/**
 * Computes an adaptive quiz plan prioritizing weak vocabulary and lower-accuracy question types.
 */
export function buildAdaptiveQuizPlan(params: {
  entries: readonly VocabularyEntry[];
  toeicCollectionIds: ReadonlySet<string>;
  profile: Pick<UserProfile, "id" | "englishLevel" | "targetLevel" | "learningPurpose">;
  preferences: Pick<PersonalizationPreferences, "preferredTopics" | "targetExam" | "dailyStudyMinutes">;
  learningRecords: Record<string, LearningRecord>;
  notebookRecords: Record<string, NotebookRecord>;
  quizAttempts: readonly QuizAttempt[];
  requestedCount?: number;
  now?: Date;
}): AdaptiveQuizPlan {
  const now = params.now ?? new Date();
  const questionCount = Math.max(
    5,
    Math.min(15, params.requestedCount ?? (params.preferences.dailyStudyMinutes >= 20 ? 10 : 8)),
  );

  const { level: targetDifficulty, reason } = adjustDifficultyLevel(
    params.profile.englishLevel,
    params.profile.targetLevel,
    params.quizAttempts,
  );

  const recommendations = rankVocabularyRecommendations(
    {
      entries: params.entries,
      toeicCollectionIds: params.toeicCollectionIds,
      profile: {
        ...params.profile,
        englishLevel: targetDifficulty,
      },
      preferences: params.preferences,
      learningRecords: params.learningRecords,
      notebookRecords: params.notebookRecords,
    },
    {
      limit: Math.max(questionCount * 2, 16),
      includeMastered: false,
      now,
    },
  );

  const prioritizedWordIds = recommendations.map((r) => r.entry.id);
  const prioritizedKinds = rankWeakQuestionKinds(params.quizAttempts);

  return {
    targetDifficulty,
    prioritizedWordIds,
    prioritizedKinds,
    questionCount,
    adaptationReason: reason,
  };
}
