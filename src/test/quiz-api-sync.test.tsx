import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiQuizRepository } from "@/features/api/quiz.api";
import {
  getCloudSnapshot,
  resetCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { AuthProvider } from "@/features/auth/auth-context";
import { mockNotebookRepository } from "@/features/mock/notebook.mock";
import { mockPersonalizationRepository } from "@/features/personalization/personalization.service";
import { mockProgressRepository } from "@/features/mock/progress.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import { RepositoryProvider, type AppRepositories } from "@/features/repositories";
import { Route as QuizRoute } from "@/routes/quiz";

describe("P0 Quiz API save, error recovery, and idempotency", () => {
  beforeEach(() => {
    resetCloudSnapshot();
    updateCloudSnapshot((prev) => ({
      ...prev,
      userId: "user-p0",
      email: "learner@vocabup.test",
      hydrated: true,
    }));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("does not credit XP or history when POST /api/quiz/attempts returns 500, and credits once on idempotent retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Database error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ duplicate: false, attemptId: "quiz-b1-retry-1", xpAwarded: 80 }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const apiQuiz = createApiQuizRepository();
    const params = {
      submissionId: "quiz-b1-retry-1",
      quizType: "adaptive",
      title: "Quiz thích ứng · B1",
      seed: 20261127,
      durationMs: 32000,
      answers: [
        { questionId: "q1", wordId: "word_000001", vocabularyId: "word_000001", kind: "multiple-choice" as const, prompt: "p1", userAnswer: "a", correctAnswer: "a", isCorrect: true },
        { questionId: "q2", wordId: "word_000002", vocabularyId: "word_000002", kind: "multiple-choice" as const, prompt: "p2", userAnswer: "b", correctAnswer: "b", isCorrect: true },
        { questionId: "q3", wordId: "word_000003", vocabularyId: "word_000003", kind: "multiple-choice" as const, prompt: "p3", userAnswer: "c", correctAnswer: "c", isCorrect: true },
        { questionId: "q4", wordId: "word_000004", vocabularyId: "word_000004", kind: "multiple-choice" as const, prompt: "p4", userAnswer: "d", correctAnswer: "d", isCorrect: true },
        { questionId: "q5", wordId: "word_000005", vocabularyId: "word_000005", kind: "multiple-choice" as const, prompt: "p5", userAnswer: "x", correctAnswer: "e", isCorrect: false },
      ],
    };

    const failed = await apiQuiz.submitQuizAttemptWithSync(params);
    expect(failed.ok).toBe(false);
    expect(failed.synced).toBe(false);
    expect(failed.attempt.score).toBe(4);
    expect(failed.attempt.xpEarned).toBe(80);

    // XP and attempt must NOT be persisted in cloud snapshot on failure
    expect(getCloudSnapshot().quizAttempts).toHaveLength(0);
    expect(getCloudSnapshot().activities).toHaveLength(0);

    // Retry with same submissionId succeeds and credits +80 XP exactly once
    const retried = await apiQuiz.submitQuizAttemptWithSync(params);
    expect(retried.ok).toBe(true);
    expect(retried.synced).toBe(true);
    expect(getCloudSnapshot().quizAttempts).toHaveLength(1);
    expect(getCloudSnapshot().activities[0]?.xpEarned).toBe(80);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Submitting same submissionId again is idempotent (no second POST, no duplicate XP)
    const secondCall = await apiQuiz.submitQuizAttemptWithSync(params);
    expect(secondCall.ok).toBe(true);
    expect(secondCall.duplicate).toBe(true);
    expect(getCloudSnapshot().activities[0]?.xpEarned).toBe(80);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renders error alert and allows retrying Quiz save on UI without losing answers or falsely awarding XP", async () => {
    const apiQuiz = createApiQuizRepository();
    const submitSpy = vi
      .spyOn(apiQuiz, "submitQuizAttemptWithSync")
      .mockResolvedValueOnce({
        ok: false,
        synced: false,
        error: "Lỗi máy chủ nội bộ (500)",
        attempt: {
          id: "quiz-ui-1",
          title: "Quiz thích ứng · B1",
          seed: 1,
          score: 4,
          incorrectCount: 1,
          skippedCount: 0,
          totalQuestions: 5,
          accuracyPercent: 80,
          durationMs: 12000,
          xpEarned: 80,
          answers: [],
          completedAt: new Date().toISOString(),
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        synced: true,
        attempt: {
          id: "quiz-ui-1",
          title: "Quiz thích ứng · B1",
          seed: 1,
          score: 4,
          incorrectCount: 1,
          skippedCount: 0,
          totalQuestions: 5,
          accuracyPercent: 80,
          durationMs: 12000,
          xpEarned: 80,
          answers: [],
          completedAt: new Date().toISOString(),
        },
      });

    const repos: AppRepositories = {
      vocabulary: mockVocabularyRepository,
      notebook: mockNotebookRepository,
      study: mockStudyRepository,
      quiz: apiQuiz,
      progress: mockProgressRepository,
      personalization: mockPersonalizationRepository,
    };

    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const quizRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/quiz",
      component: QuizRoute.options.component!,
    });
    const queryClient = new QueryClient();
    const router = createRouter({
      routeTree: rootRoute.addChildren([quizRoute]),
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/quiz?source=adaptive"] }),
    });
    await router.load();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider forceMode="mock">
          <RepositoryProvider repositories={repos}>
            <RouterProvider router={router} />
          </RepositoryProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const startBtn = await screen.findByRole("button", { name: /Bắt đầu làm Quiz/i });
    fireEvent.click(startBtn);

    // Skip all 5 questions quickly to complete the quiz
    for (let i = 0; i < 5; i += 1) {
      const skipBtn = await screen.findByRole("button", { name: /Bỏ qua/i });
      fireEvent.click(skipBtn);
      const nextBtn = await screen.findByRole("button", {
        name: i < 4 ? /Câu tiếp theo/i : /Xem kết quả/i,
      });
      fireEvent.click(nextBtn);
    }

    expect(await screen.findByText(/Chưa thể lưu kết quả Quiz lên máy chủ/i)).toBeInTheDocument();
    expect(screen.getByText(/Chưa lưu \(\+80\)/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole("button", { name: /Thử lưu lại/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Chưa thể lưu kết quả Quiz lên máy chủ/i)).not.toBeInTheDocument();
    });
    expect(screen.getByText("+80")).toBeInTheDocument();
    expect(submitSpy).toHaveBeenCalledTimes(2);
    expect(submitSpy.mock.calls[0]?.[0].submissionId).toBe(submitSpy.mock.calls[1]?.[0].submissionId);
  }, 15_000);
});
