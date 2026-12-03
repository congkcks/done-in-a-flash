import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AuthProvider } from "@/features/auth/auth-context";
import { mockNotebookRepository } from "@/features/mock/notebook.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import { RepositoryProvider } from "@/features/repositories";
import { resetDemoAuthForTests, signInDemo } from "@/features/shared/demo-auth";
import { resetStorageForTests } from "@/features/shared/storage";
import { Route as DashboardRoute } from "@/routes/dashboard";
import { Route as FlashcardsRoute } from "@/routes/flashcards";
import { Route as IndexRoute } from "@/routes/index";
import { Route as LoginRoute } from "@/routes/login";
import { Route as NotebookRoute } from "@/routes/notebook";
import { Route as OnboardingRoute } from "@/routes/onboarding";
import { Route as PlacementTestRoute } from "@/routes/placement-test";
import { Route as ProfileRoute } from "@/routes/profile";
import { Route as QuizRoute } from "@/routes/quiz";
import { Route as RegisterRoute } from "@/routes/register";
import { Route as ReviewRoute } from "@/routes/review";
import { Route as StatisticsRoute } from "@/routes/statistics";
import { Route as VocabularyWordRoute } from "@/routes/vocabulary/$wordId";
import { Route as VocabularyIndexRoute } from "@/routes/vocabulary/index";

function createTestRouter(initialPath: string) {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  });

  const testRoutes = [
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: IndexRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/dashboard",
      component: DashboardRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/login",
      component: LoginRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/register",
      component: RegisterRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/onboarding",
      component: OnboardingRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/placement-test",
      component: PlacementTestRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/profile",
      component: ProfileRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/vocabulary",
      component: VocabularyIndexRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/vocabulary/$wordId",
      component: VocabularyWordRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/flashcards",
      component: FlashcardsRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/review",
      component: ReviewRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/quiz",
      component: QuizRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/notebook",
      component: NotebookRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/statistics",
      component: StatisticsRoute.options.component!,
    }),
  ];

  const routeTree = rootRoute.addChildren(testRoutes);
  const queryClient = new QueryClient();

  return {
    queryClient,
    router: createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: [initialPath] }),
    }),
  };
}

async function renderAtPath(path: string) {
  const { queryClient, router } = createTestRouter(path);
  await router.load();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider forceMode="mock">
        <RepositoryProvider>
          <RouterProvider router={router} />
        </RepositoryProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("VocabUp Integrated UI flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders 7-chapter editorial Landing Page with interactive preview controls", async () => {
    await renderAtPath("/");

    expect(
      await screen.findByText(/gần hơn đến tự do ngôn ngữ\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Khám phá thế giới qua 3,522+ tinh hoa từ ngữ."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hãy biến từ vựng thành/i)).toBeInTheDocument();
    expect(screen.getByText(/Ghi nhớ hôm nay\./i)).toBeInTheDocument();
    expect(
      screen.getByText("Lộ trình riêng biệt, đo ni đóng giày cho bạn."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Càng học, gốc càng sâu. Tán lá tri thức càng xum xuê."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Từ tiếp theo sẽ mở ra điều gì trong/i),
    ).toBeInTheDocument();

    // Chapter 02 search filters vocabulary showcase cards
    const searchInput = screen.getByLabelText("Tìm kiếm từ vựng mẫu");
    fireEvent.change(searchInput, { target: { value: "ambiguous" } });
    expect(screen.getByRole("heading", { name: "ambiguous" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "resilient" })).not.toBeInTheDocument();

    // Chapter 03 interactive 4-stage method sandbox (Flashcard 3D & Mini Quiz)
    fireEvent.click(screen.getByRole("button", { name: "2. Flashcard 3D" }));
    const flipButton = await screen.findByRole("button", {
      name: /Bấm để lật xem giải nghĩa/i,
    });
    fireEvent.click(flipButton);
    expect(await screen.findByText("Kiên trì, bền chí")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "3. Mini Quiz" }));
    fireEvent.click(await screen.findByRole("button", { name: /Persist/i }));
    expect(await screen.findByText(/✓ \+20 XP Đã nhận!/i)).toBeInTheDocument();

    // Chapter 04 SRS rating evaluation feedback
    fireEvent.click(screen.getByRole("button", { name: "Dễ (7 ngày)" }));
    expect(
      await screen.findByText(/Thuật toán đã cập nhật chu kỳ ôn tập kế tiếp \(7 ngày\)/i),
    ).toBeInTheDocument();

    // Chapter 05 journey track switcher
    fireEvent.click(
      screen.getByRole("button", { name: /Vững vàng Trung cấp B1/i }),
    );
    expect(await screen.findByText("Hoàng Nam · Lộ trình B1")).toBeInTheDocument();

    // P3: Footer links to /privacy and /terms, and no IELTS 7.5+ / C1-C2 marketing claims
    expect(screen.getByRole("link", { name: "Chính sách bảo mật" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Điều khoản sử dụng" })).toHaveAttribute("href", "/terms");
    expect(screen.queryByText(/IELTS 7\.5\+/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/CEFR A1 đến C2/i)).not.toBeInTheDocument();
  }, 15_000);

  it("shows Vào học ngay CTA on Landing Page when user is signed in", async () => {
    signInDemo("minhanh@vocabup.demo", "Minh Anh");
    await renderAtPath("/");

    const enterLinks = await screen.findAllByRole("link", { name: /Vào học ngay/i });
    expect(enterLinks.length).toBeGreaterThanOrEqual(1);
    expect(enterLinks[0]).toHaveAttribute("href", "/dashboard");
  });

  it("renders Dashboard at /dashboard with real dataset counts, level switcher, and quick lesson", async () => {
    await renderAtPath("/dashboard");

    expect(await screen.findByText(/Chào buổi sáng, Minh Anh/i)).toBeInTheDocument();
    expect(screen.getByText(/0\/3\.522/i)).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", { name: "Điều hướng chính" });
    expect(within(sidebar).queryByText(/Mục tiêu hôm nay/i)).not.toBeInTheDocument();
    expect(within(sidebar).queryByText(/NestJS|PostgreSQL|Mock Mode/i)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mục tiêu mỗi ngày" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "TOEIC" }));
    expect(await screen.findByText("Công sở & Cuộc họp TOEIC")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Tiếp tục học/i }));
    expect(await screen.findByText("Từ mới hôm nay")).toBeInTheDocument();
  });

  it("supports browsing, searching, saving, and clearing filters on /vocabulary", async () => {
    await renderAtPath("/vocabulary");

    expect(await screen.findByText("abandon")).toBeInTheDocument();

    const searchInput = await screen.findByLabelText("Tìm kiếm từ vựng");
    fireEvent.change(searchInput, { target: { value: "zzzz-not-found" } });

    expect(await screen.findByText("Không tìm thấy từ vựng phù hợp")).toBeInTheDocument();
    const clearButtons = screen.getAllByRole("button", { name: /Xóa bộ lọc/i });
    fireEvent.click(clearButtons[0]!);
    expect(await screen.findByText("abandon")).toBeInTheDocument();

    // Save word_000001 (abandon)
    const saveBtn = screen.getByRole("button", { name: "Lưu abandon vào sổ tay" });
    fireEvent.click(saveBtn);
    const notices = await screen.findAllByText("Đã lưu vào sổ tay.");
    expect(notices.length).toBeGreaterThanOrEqual(1);
  });

  it("renders word detail with multiple meanings, highlights, word forms, and disambiguates duplicate slugs", async () => {
    await renderAtPath("/vocabulary/word_000001");

    expect(await screen.findByRole("heading", { name: "abandon" })).toBeInTheDocument();
    expect(screen.getByText(/bỏ rơi, ruồng bỏ/i)).toBeInTheDocument();
    expect(screen.getByText(/từ bỏ, bỏ dở/i)).toBeInTheDocument();
    expect(screen.getByText(/abandoning/i)).toBeInTheDocument();

    cleanup();
    await renderAtPath("/vocabulary/close");
    expect(await screen.findByText(/Có 2 mục từ cho “close”/i)).toBeInTheDocument();
  });

  it("hides flashcard meaning initially, reveals multiple meanings on flip, and completes a session", async () => {
    await renderAtPath("/flashcards");

    const startButtons = await screen.findAllByRole("button", { name: /Bắt đầu học/i });
    fireEvent.click(startButtons[0]!);

    expect(await screen.findByText("Mặt trước · Nhấn để lật")).toBeInTheDocument();

    // P2: Rating buttons must be disabled before flipping the flashcard
    expect(screen.getByRole("button", { name: "Again" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Good" })).toBeDisabled();

    const card = screen.getByRole("button", { name: /Lật thẻ để xem nghĩa/i });
    fireEvent.click(card);

    expect(await screen.findByText("Mặt sau · Nghĩa & Ví dụ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Again" })).toBeEnabled();

    const goodBtn = screen.getByRole("button", { name: "Good" });
    fireEvent.click(goodBtn);

    const endBtn = screen.getByRole("button", { name: /Kết thúc phiên/i });
    fireEvent.click(endBtn);
    expect(await screen.findByText("Tổng kết phiên Flashcard")).toBeInTheDocument();
  });

  it("persists saved words in notebook and removes them cleanly", async () => {
    mockNotebookRepository.saveWord("word_001299");
    await renderAtPath("/notebook");

    expect(await screen.findByText("fresh")).toBeInTheDocument();
    const removeButton = screen.getByRole("button", { name: "Bỏ fresh khỏi sổ tay" });
    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(screen.queryByText("fresh")).not.toBeInTheDocument();
    });
  });

  it("renders review queue and rates a due word, then persists across simulated reload", async () => {
    mockStudyRepository.submitReview("word_000001", "again", new Date("2026-11-20T09:00:00.000Z"));
    await renderAtPath("/review");

    expect(await screen.findByText("abandon")).toBeInTheDocument();
    const revealBtn = await screen.findByRole("button", { name: /Hiện nghĩa & đánh giá/i });
    fireEvent.click(revealBtn);

    const easyBtn = await screen.findByRole("button", { name: /Easy/i });
    fireEvent.click(easyBtn);

    expect(await screen.findByText(/Lịch ôn tiếp theo:/i)).toBeInTheDocument();

    // Simulate browser refresh by clearing in-memory cache and re-hydrating from localStorage
    cleanup();
    resetStorageForTests();
    await renderAtPath("/dashboard");
    expect(await screen.findByText(/1\/3\.522/i)).toBeInTheDocument();
  });

  it("starts a quiz, completes it, hides context-choice translation before answer, and renders statistics page", async () => {
    await renderAtPath("/quiz");
    // Select context-choice mode so we verify translation is hidden before answering
    const modeTrigger = screen.getByLabelText("Chọn dạng câu hỏi Quiz");
    fireEvent.click(modeTrigger);
    const ctxItem = await screen.findByRole("option", { name: "Chọn từ theo ngữ cảnh" });
    fireEvent.click(ctxItem);

    const startBtn = await screen.findByRole("button", { name: /Bắt đầu làm Quiz/i });
    fireEvent.click(startBtn);
    expect(await screen.findByText(/Câu 1 \//i)).toBeInTheDocument();
    expect(screen.queryByText(/Bản dịch:/i)).not.toBeInTheDocument();

    // Pick first option and submit to reveal translation
    const optionButtons = screen
      .getAllByRole("button")
      .filter((btn) => !btn.textContent?.includes("Bỏ qua") && !btn.textContent?.includes("Kiểm tra đáp án") && !btn.closest("header") && !btn.closest("aside"));
    if (optionButtons[0]) {
      fireEvent.click(optionButtons[0]);
      fireEvent.click(screen.getByRole("button", { name: /Kiểm tra đáp án/i }));
      expect(await screen.findByText(/Bản dịch:/i)).toBeInTheDocument();
    }

    cleanup();
    await renderAtPath("/statistics");
    expect(await screen.findByText("Huy hiệu thành tựu")).toBeInTheDocument();
    expect(screen.getByText("Tiến độ theo cấp độ từ vựng")).toBeInTheDocument();
  });

  it("supports studying saved words from notebook in flashcards", async () => {
    mockNotebookRepository.saveWord("word_000001");
    await renderAtPath("/notebook");

    const studyBtn = await screen.findByRole("button", { name: /Học Flashcard \(1\)/i });
    fireEvent.click(studyBtn);

    expect(await screen.findByText("Mặt trước · Nhấn để lật")).toBeInTheDocument();
    expect(screen.getByText("abandon")).toBeInTheDocument();
  });

  it("renders onboarding, placement test, and profile settings flows", async () => {
    await renderAtPath("/onboarding");
    expect(await screen.findByText("Thiết lập lộ trình học của bạn")).toBeInTheDocument();

    cleanup();
    await renderAtPath("/placement-test");
    expect(await screen.findByText("Kiểm tra vốn từ vựng A1 – B1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu đánh giá/i }));
    expect(await screen.findByText(/Câu 1 \/ 9/i)).toBeInTheDocument();

    cleanup();
    await renderAtPath("/profile");
    expect(await screen.findByRole("heading", { name: "Hồ sơ & Cài đặt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Xuất dữ liệu JSON/i })).toBeInTheDocument();
  });
});
