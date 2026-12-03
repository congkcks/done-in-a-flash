import { ApiError, apiRequest } from "@/features/api/http-client";
import {
  getCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { mockQuizRepository } from "@/features/mock/quiz.mock";
import type {
  GeneratedQuiz,
  QuizGenerationConfig,
  QuizRepository,
  QuizSubmissionResult,
  SubmitQuizParams,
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
  QuizAttempt,
} from "@/features/shared/types";

function buildQuizSubmissionArtifacts(params: SubmitQuizParams) {
  const snap = getCloudSnapshot();
  const skippedCount = params.answers.filter((a) => a.skipped).length;
  const incorrectCount = params.answers.filter((a) => !a.skipped && !a.isCorrect).length;
  const correctCount = params.answers.filter((a) => !a.skipped && a.isCorrect).length;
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
    seed: Math.trunc(Number(params.seed) || 0),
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

  const updatedRecordsMap = new Map<string, LearningRecord>();
  const uniqueWordIds = new Set<string>();

  for (const ans of params.answers) {
    if (ans.skipped) continue;
    const wordId = ans.vocabularyId || ans.wordId;
    if (!wordId) continue;
    uniqueWordIds.add(wordId);
    const current =
      updatedRecordsMap.get(wordId) ??
      snap.learningRecords[wordId] ??
      createEmptyLearningRecord(wordId, snap.userId);
    const nextRec = applyQuizAnswerToLearningRecord(current, ans.isCorrect, now);
    updatedRecordsMap.set(wordId, nextRec);
  }

  const updatedRecordsList = Array.from(updatedRecordsMap.values());

  const logEntry: ActivityLogEntry = {
    id: `log-${attemptId}`,
    kind: "quiz",
    title: `Hoàn thành ${params.title} (${score}/${params.answers.length} · ${accuracyPercent}%)`,
    xpEarned,
    wordsCount: uniqueWordIds.size,
    createdAt: nowIso,
  };

  return {
    attemptId,
    attempt,
    score,
    incorrectCount,
    skippedCount,
    xpEarned,
    todayKey,
    uniqueWordIds,
    updatedRecordsMap,
    updatedRecordsList,
    logEntry,
  };
}

function commitQuizAttemptToSnapshot(
  artifacts: ReturnType<typeof buildQuizSubmissionArtifacts>,
): void {
  updateCloudSnapshot((prev) => {
    if (prev.quizAttempts.some((a) => a.id === artifacts.attemptId)) {
      return {
        ...prev,
        syncStatus: "synced",
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
      };
    }

    const nextRecords: Record<string, LearningRecord> = { ...prev.learningRecords };
    for (const [vocabId, rec] of artifacts.updatedRecordsMap.entries()) {
      nextRecords[vocabId] = rec;
    }

    const idx = prev.activities.findIndex((a) => a.dateKey === artifacts.todayKey);
    const nextActivities =
      idx === -1
        ? [
            {
              dateKey: artifacts.todayKey,
              wordsCount: artifacts.uniqueWordIds.size,
              xpEarned: artifacts.xpEarned,
              sessionsCount: 1,
            },
            ...prev.activities,
          ]
        : prev.activities.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  wordsCount: item.wordsCount + artifacts.uniqueWordIds.size,
                  xpEarned: item.xpEarned + artifacts.xpEarned,
                  sessionsCount: item.sessionsCount + 1,
                }
              : item,
          );

    return {
      ...prev,
      syncStatus: "synced",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      learningRecords: nextRecords,
      quizAttempts: [artifacts.attempt, ...prev.quizAttempts].slice(0, 30),
      activities: nextActivities,
      activityLogs: [artifacts.logEntry, ...prev.activityLogs].slice(0, 50),
    };
  });
}

export function createApiQuizRepository(): QuizRepository {
  return {
    generateQuiz(config: QuizGenerationConfig = {}): GeneratedQuiz {
      const snap = getCloudSnapshot();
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

    submitQuizAttempt(params: SubmitQuizParams): QuizAttempt {
      const snap = getCloudSnapshot();
      if (params.submissionId) {
        const existing = snap.quizAttempts.find((a) => a.id === params.submissionId);
        if (existing) return existing;
      }
      const artifacts = buildQuizSubmissionArtifacts(params);
      void this.submitQuizAttemptWithSync({ ...params, submissionId: artifacts.attemptId });
      return artifacts.attempt;
    },

    async submitQuizAttemptWithSync(params: SubmitQuizParams): Promise<QuizSubmissionResult> {
      const snap = getCloudSnapshot();
      if (params.submissionId) {
        const existing = snap.quizAttempts.find((a) => a.id === params.submissionId);
        if (existing) {
          return { ok: true, attempt: existing, synced: true, duplicate: true };
        }
      }

      const artifacts = buildQuizSubmissionArtifacts(params);
      const quizType = params.quizType || "mix";

      updateCloudSnapshot((prev) => ({
        ...prev,
        syncStatus: "syncing",
        lastError: null,
      }));

      try {
        const res = await apiRequest<{ duplicate?: boolean; attemptId: string; xpAwarded?: number }>(
          "/api/quiz/attempts",
          {
            method: "POST",
            body: JSON.stringify({
              attemptId: artifacts.attemptId,
              quizType,
              title: params.title,
              seed: artifacts.attempt.seed,
              totalQuestions: params.answers.length,
              correctAnswers: artifacts.score,
              incorrectAnswers: artifacts.incorrectCount,
              skippedAnswers: artifacts.skippedCount,
              durationSeconds: Math.round((params.durationMs ?? 0) / 1000),
              xpEarned: artifacts.xpEarned,
              activityDate: artifacts.todayKey,
              answers: params.answers.map((ans) => ({
                questionId: ans.questionId,
                vocabularyId: ans.vocabularyId || ans.wordId,
                meaningId: ans.meaningId,
                kind: ans.kind,
                prompt: ans.prompt,
                userAnswer: ans.userAnswer,
                correctAnswer: ans.correctAnswer,
                explanation: ans.explanation,
                isCorrect: Boolean(ans.isCorrect),
                skipped: Boolean(ans.skipped),
              })),
              recordUpdates: artifacts.updatedRecordsList,
            }),
          },
        );

        commitQuizAttemptToSnapshot(artifacts);
        return {
          ok: true,
          attempt: artifacts.attempt,
          synced: true,
          duplicate: Boolean(res?.duplicate),
        };
      } catch (err) {
        const status = err instanceof ApiError ? err.status : undefined;
        const message =
          err instanceof Error ? err.message : "Không thể lưu kết quả Quiz lên máy chủ.";

        // Safe debug log without tokens, cookies, or personal credentials
        console.error("[VocabUp][Quiz] Save failed", {
          attemptId: artifacts.attemptId,
          quizType,
          totalQuestions: params.answers.length,
          recordUpdatesCount: artifacts.updatedRecordsList.length,
          status,
          message,
        });

        updateCloudSnapshot((prev) => ({
          ...prev,
          syncStatus: "error",
          lastError: `Lưu Quiz thất bại: ${message}`,
        }));

        return {
          ok: false,
          attempt: artifacts.attempt,
          synced: false,
          error: message,
        };
      }
    },

    getAttempts(): QuizAttempt[] {
      return getCloudSnapshot().quizAttempts;
    },
  };
}
