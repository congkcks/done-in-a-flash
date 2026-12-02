import { existsSync } from "node:fs";
import path from "node:path";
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

import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/features/auth/auth-context";
import { RepositoryProvider } from "@/features/repositories";
import { resetDemoAuthForTests } from "@/features/shared/demo-auth";
import { resetStorageForTests } from "@/features/shared/storage";
import { Route as DonateRoute } from "@/routes/donate";
import { Route as IndexRoute } from "@/routes/index";

function renderDonatePage() {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <Outlet />
        <Toaster position="bottom-right" richColors />
      </>
    ),
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: IndexRoute.options.component!,
  });

  const donateRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/donate",
    component: DonateRoute.options.component!,
  });

  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, donateRoute]),
    history: createMemoryHistory({ initialEntries: ["/donate"] }),
  });

  const queryClient = new QueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RepositoryProvider>
          <RouterProvider router={router} />
        </RepositoryProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("Donate page (/donate)", () => {
  beforeEach(() => {
    resetStorageForTests();
    resetDemoAuthForTests();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("includes the official BIDV QR image asset in public/images/donate/", () => {
    const qrPath = path.resolve(process.cwd(), "public/images/donate/vocabup-bidv-qr.png");
    expect(existsSync(qrPath)).toBe(true);
  });

  it("renders without requiring login, displays official BIDV QR and exact bank info", async () => {
    renderDonatePage();

    expect(await screen.findByRole("heading", { name: /Giúp VocabUp đi xa hơn!/i })).toBeInTheDocument();
    expect(
      screen.getByText(/Một ly cà phê nhỏ, tiếp thêm động lực để VocabUp phát triển\./i),
    ).toBeInTheDocument();

    const qrImage = screen.getByRole("img", { name: /Mã QR BIDV/i });
    expect(qrImage).toHaveAttribute("src", "/images/donate/vocabup-bidv-qr.png");

    expect(screen.getByText("BIDV")).toBeInTheDocument();
    expect(screen.getByText("VU VAN HA CONG")).toBeInTheDocument();
    expect(screen.getByText("4880702985")).toBeInTheDocument();
    expect(screen.getByText("VOCABUP DONATE")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Cảm ơn bạn đã đồng hành!/i })).toBeInTheDocument();
  });

  it("defaults to 10.000đ, allows switching presets, and supports custom donation amount input", async () => {
    renderDonatePage();

    const defaultPreset = await screen.findByRole("radio", { name: /10\.000đ/i });
    expect(defaultPreset).toHaveAttribute("aria-checked", "true");

    const preset50 = screen.getByRole("radio", { name: /50\.000đ/i });
    fireEvent.click(preset50);
    expect(preset50).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("50.000đ", { selector: "strong" })).toBeInTheDocument();

    const customPreset = screen.getByRole("radio", { name: /Số tiền khác/i });
    fireEvent.click(customPreset);

    const customInput = screen.getByLabelText(/Nhập số tiền bạn muốn ủng hộ/i);
    fireEvent.change(customInput, { target: { value: "75000" } });

    expect(screen.getByText("75.000đ", { selector: "strong" })).toBeInTheDocument();
  });

  it("copies account number and transfer note and shows toast feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderDonatePage();

    const copyAccountBtn = await screen.findByRole("button", { name: /Sao chép số tài khoản$/i });
    fireEvent.click(copyAccountBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("4880702985");
      expect(screen.getByText(/Đã sao chép số tài khoản: 4880702985/i)).toBeInTheDocument();
    });

    const copyNoteBtn = screen.getByRole("button", { name: /Sao chép nội dung$/i });
    fireEvent.click(copyNoteBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("VOCABUP DONATE");
      expect(
        screen.getByText(/Đã sao chép nội dung chuyển khoản: VOCABUP DONATE/i),
      ).toBeInTheDocument();
    });
  });

  it("triggers QR download and toast notification", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["qr-png"], { type: "image/png" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const createObjectURL = vi.fn().mockReturnValue("blob:qr-test");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderDonatePage();

    const downloadBtn = await screen.findByRole("button", { name: /Tải mã QR/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/images/donate/vocabup-bidv-qr.png");
      expect(clickSpy).toHaveBeenCalled();
      expect(screen.getByText(/Đã tải mã QR BIDV về thiết bị\./i)).toBeInTheDocument();
    });
  });

  it("displays visible Donate CTA links on the Landing Page near Hero and Final CTA", async () => {
    const rootRoute = createRootRoute({
      component: () => <Outlet />,
    });
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: IndexRoute.options.component!,
    });
    const donateRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/donate",
      component: DonateRoute.options.component!,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute, donateRoute]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <RepositoryProvider>
            <RouterProvider router={router} />
          </RepositoryProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const donateCtas = await screen.findAllByRole("link", {
      name: /Ủng hộ VocabUp – Tiếp thêm động lực phát triển/i,
    });
    expect(donateCtas.length).toBe(2);
    for (const cta of donateCtas) {
      expect(cta).toHaveAttribute("href", "/donate");
    }
  });
});
