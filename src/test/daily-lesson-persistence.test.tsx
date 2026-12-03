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

import { createApiProgressRepository } from "@/features/api/progress.api";
import { createApiStudyRepository } from "@/features/api/study.api";
import {
  getCloudSnapshot,
  resetCloudSnapshot,
  updateCloudSnapshot,
} from "@/features/api/sync.service";
import { AuthProvider } from "@/features/auth/auth-context";
import { mockNotebookRepository } from "@/features/mock/notebook.mock";
import { mockPersonalizationRepository } from "@/features/personalization/personalization.service";
import { mockQuizRepository } from "@/features/mock/quiz.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import { mockVocabularyRepository } from "@/features/mock/vocabulary.mock";
import { RepositoryProvider, type AppRepositories } from "@/features/repositories";
import { resetDemoAuthForTests } from "@/features/shared/demo-auth";
import { resetStorageForTests } from "@/features/shared/storage";
import { Route as DashboardRoute } from "@/routes/dashboard";

describe("P1 Daily lesson per-word persistence and Review due queue", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
    resetCloudSnapshot();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("persists each word status ('Đã nhớ' -> learning, 'Ôn lại' -> due in /review) via /api/study/review", async () => {
    updateCloudSnapshot((prev) => ({
      ...prev,
      userId: "user-lesson-1",
      email: "lesson@vocabup.test",
      hydrated: true,
    }));

    const reviewCalls: Array<Record<string, unknown>> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/study/review")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        reviewCalls.push(body);
        return new Response(JSON.stringify({ duplicate: false, eventId: body["eventId"] }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const apiStudy = createApiStudyRepository();
    const apiProgress = createApiProgressRepository();
    const apiRepos: AppRepositories = {
      vocabulary: mockVocabularyRepository,
      notebook: mockNotebookRepository,
      study: apiStudy,
      quiz: mockQuizRepository,
      progress: apiProgress,
      personalization: mockPersonalizationRepository,
    };

    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const dashRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/dashboard",
      component: DashboardRoute.options.component!,
    });
    const queryClient = new QueryClient();
    const router = createRouter({
      routeTree: rootRoute.addChildren([dashRoute]),
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/dashboard"] }),
    });
    await router.load();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider forceMode="mock">
          <RepositoryProvider repositories={apiRepos}>
            <RouterProvider router={router} />
          </RepositoryProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const continueBtn = await screen.findByRole("button", { name: /Tiếp tục học/i });
    fireEvent.click(continueBtn);
    expect(await screen.findByText("Từ mới hôm nay")).toBeInTheDocument();

    // Mark word 1 as "Ôn lại", words 2..5 as "Đã nhớ"
    fireEvent.click(screen.getByRole("button", { name: /Ôn lại/i }));
    for (let i = 1; i < 5; i += 1) {
      await waitFor(() => {
        expect(screen.getByText(`${i + 1} / 5`)).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole("button", { name: /Đã nhớ/i }));
    }

    expect(await screen.findByText(/Tuyệt vời, hoàn thành rồi!/i)).toBeInTheDocument();

    // Verify 5 distinct /api/study/review calls were sent with exact statuses
    expect(reviewCalls).toHaveLength(5);
    expect(reviewCalls[0]?.["eventType"]).toBe("lesson");
    expect(reviewCalls[0]?.["rating"]).toBe("again");
    expect(reviewCalls[1]?.["rating"]).toBe("good");

    const firstWordId = String(reviewCalls[0]?.["vocabularyId"]);
    const secondWordId = String(reviewCalls[1]?.["vocabularyId"]);
    const snap = getCloudSnapshot();

    expect(snap.learningRecords[firstWordId]?.status).toBe("learning");
    expect(snap.learningRecords[firstWordId]?.lastRating).toBe("again");
    expect(snap.learningRecords[secondWordId]?.status).toBe("learning");
    expect(snap.learningRecords[secondWordId]?.lastRating).toBe("good");

    // Word marked "Ôn lại" must appear immediately in /review due queue
    const dueQueue = apiStudy.getDueQueue();
    expect(dueQueue.some((item) => item.entry.id === firstWordId)).toBe(true);
    expect(dueQueue.some((item) => item.entry.id === secondWordId)).toBe(false);
  }, 15_000);

  it("keeps 'Ôn lại' word in due queue and non-'Mới' status in mock mode too", async () => {
    const resAgain = await mockStudyRepository.recordLessonWordRating("word_000001", "again");
    const resGood = await mockStudyRepository.recordLessonWordRating("word_000002", "remembered");

    expect(resAgain.ok).toBe(true);
    expect(resAgain.result?.progress.masteryStatus).toBe("learning");
    expect(resAgain.result?.progress.status).toBe("due");
    expect(resGood.ok).toBe(true);
    expect(resGood.result?.progress.masteryStatus).toBe("learning");
    expect(resGood.result?.progress.status).toBe("learning");

    const dueIds = mockStudyRepository.getDueQueue().map((item) => item.entry.id);
    expect(dueIds).toContain("word_000001");
    expect(dueIds).not.toContain("word_000002");
  });
});
