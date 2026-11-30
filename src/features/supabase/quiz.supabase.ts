import { mockQuizRepository } from "@/features/mock/quiz.mock";
import type {
  GeneratedQuiz,
  QuizGenerationConfig,
  QuizRepository,
} from "@/features/quiz/quiz.repository";
import { getLocalDateKey } from "@/features/shared/date";
import {
  applyQuizAnswerToLearningRecord,
  calculateQuizScore,
  createEmptyLearningRecord,
} from "@/features/shared/learning-rules";
import type {
  ActivityLogEntry,
  LearningRecord,
  QuizAnswerRecord,
  QuizAttempt,
} from "@/features/shared/types";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import type { Json } from "@/features/supabase/database.types";
import {
  enqueueCloudMutation,
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/supabase/sync.service";

export function createSupabaseQuizRepository(
  getClient: () => TypedSupabaseClient | null,
): QuizRepository {
  return {
    generateQuiz(config: QuizGenerationConfig = {}): GeneratedQuiz {
      const snap = getCloudSnapshot();
      // For saved/incorrect sources, supply cloud wordIds explicitly
      if (config.source === "saved" && !config.wordIds) {
        return mockQuizRepository.generateQuiz({
          ...config,
          source: "custom",
          wordIds: Object.keys(snap.notebookRecords),
        });
      }
      if (config.source === "incorrect" && !config.wordIds) {
        const weakIds = Object.values(snap.learningRecords)
          .filter((r) => r.incorrectCount > 0)
          .map((r) => r.vocabularyId);
        return mockQuizRepository.generateQuiz({
          ...config,
          source: "custom",
          wordIds: weakIds,
        });
      }
      return mockQuizRepository.generateQuiz(config);
    },

    submitQuizAttempt(params: {
      submissionId?: string;
      title: string;
      seed: number;
      durationMs?: number;
      answers: QuizAnswerRecord[];
    }): QuizAttempt {
      const snap = getCloudSnapshot();
      if (params.submissionId) {
        const existing = snap.quizAttempts.find((a) => a.id === params.submissionId);
        if (existing) return existing;
      }

      const skippedCount = params.answers.filter((a) => a.skipped).length;
      const correctCount = params.answers.filter((a) => !a.skipped && a.isCorrect).length;
      const incorrectCount = params.answers.filter((a) => !a.skipped && !a.isCorrect).length;
      const { score, accuracyPercent, xpEarned } = calculateQuizScore(
        correctCount,
        params.answers.length,
      );
      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getLocalDateKey(now);

      const attemptId =
        params.submissionId ?? `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const attempt: QuizAttempt = {
        id: attemptId,
        title: params.title,
        seed: params.seed,
        score,
        incorrectCount,
        skippedCount,
        totalQuestions: params.answers.length,
        accuracyPercent,
        durationMs: Math.max(0, params.durationMs ?? 0),
        xpEarned,
        answers: params.answers,
        completedAt: nowIso,
      };

      const nextRecords: Record<string, LearningRecord> = { ...snap.learningRecords };
      const updatedRecordsList: LearningRecord[] = [];
      const uniqueWordIds = new Set<string>();

      for (const ans of params.answers) {
        if (ans.skipped) continue;
        const wordId = ans.vocabularyId || ans.wordId;
        uniqueWordIds.add(wordId);
        const current = nextRecords[wordId] ?? createEmptyLearningRecord(wordId, snap.userId);
        const nextRec = applyQuizAnswerToLearningRecord(current, ans.isCorrect, now);
        nextRecords[wordId] = nextRec;
        updatedRecordsList.push(nextRec);
      }

      const logEntry: ActivityLogEntry = {
        id: `log-${attemptId}`,
        kind: "quiz",
        title: `Hoàn thành ${params.title} (${score}/${params.answers.length} · ${accuracyPercent}%)`,
        xpEarned,
        wordsCount: uniqueWordIds.size,
        createdAt: nowIso,
      };

      updateCloudSnapshot((prev) => {
        if (prev.quizAttempts.some((a) => a.id === attemptId)) return prev;
        const idx = prev.activities.findIndex((a) => a.dateKey === todayKey);
        const nextActivities =
          idx === -1
            ? [
                {
                  dateKey: todayKey,
                  wordsCount: uniqueWordIds.size,
                  xpEarned,
                  sessionsCount: 1,
                },
                ...prev.activities,
              ]
            : prev.activities.map((item, i) =>
                i === idx
                  ? {
                      ...item,
                      wordsCount: item.wordsCount + uniqueWordIds.size,
                      xpEarned: item.xpEarned + xpEarned,
                      sessionsCount: item.sessionsCount + 1,
                    }
                  : item,
              );

        return {
          ...prev,
          learningRecords: nextRecords,
          quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 30),
          activities: nextActivities,
          activityLogs: [logEntry, ...prev.activityLogs].slice(0, 50),
        };
      });

      void enqueueCloudMutation(getClient(), {
        id: `quiz-${attemptId}`,
        kind: "rpc",
        description: `Lưu kết quả Quiz "${params.title}"`,
        run: async (client) => {
          const { error } = await client.rpc("submit_quiz_attempt_tx", {
            p_attempt_id: attemptId,
            p_quiz_type: "mix",
            p_title: params.title,
            p_seed: params.seed,
            p_total_questions: params.answers.length,
            p_correct_answers: score,
            p_incorrect_answers: incorrectCount,
            p_skipped_answers: skippedCount,
            p_duration_seconds: Math.round((params.durationMs ?? 0) / 1000),
            p_xp_earned: xpEarned,
            p_activity_date: todayKey,
            p_answers: params.answers as unknown as Json,
            p_record_updates: updatedRecordsList as unknown as Json,
          });
          if (error) throw error;
        },
      });

      return attempt;
    },

    getAttempts(): QuizAttempt[] {
      return getCloudSnapshot().quizAttempts;
    },
  };
}
