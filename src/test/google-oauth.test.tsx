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
import { afterEach, describe, expect, it, vi } from "vitest";

import { mapApiAuthError } from "@/features/api/auth.api";
import {
  getGoogleAuthStartUrl,
  sanitizeInternalRedirectPath,
} from "@/features/api/config";
import { clearAccessToken, getAccessToken } from "@/features/api/http-client";
import { AuthProvider, ProtectedRoute } from "@/features/auth/auth-context";
import { RepositoryProvider } from "@/features/repositories";
import { Route as LoginRoute } from "@/routes/login";
import { Route as RegisterRoute } from "@/routes/register";

async function renderAuthRoute(path: "/login" | "/register") {
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/login",
    component: LoginRoute.options.component!,
  });
  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/register",
    component: RegisterRoute.options.component!,
  });
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree: rootRoute.addChildren([loginRoute, registerRoute]),
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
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

describe("NestJS Google OAuth & JWT frontend integration", () => {
  afterEach(() => {
    clearAccessToken();
    cleanup();
    vi.restoreAllMocks();
  });

  it("maps Google OAuth and account-linking error codes cleanly in Vietnamese", () => {
    expect(mapApiAuthError("access_denied")).toContain("hủy");
    expect(mapApiAuthError("invalid_oauth_state")).toContain("OAuth state");
    expect(mapApiAuthError("google_not_configured")).toContain("GOOGLE_CLIENT_ID");
    expect(mapApiAuthError("email_exists_unverified")).toContain("chưa xác minh");
    expect(mapApiAuthError("provider_email_needs_verification")).toContain("xác minh");
  });

  it("sanitizes post-OAuth internal redirects and builds safe Google start URL", () => {
    expect(sanitizeInternalRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/vocabulary?level=A1")).toBe("/vocabulary?level=A1");
    expect(sanitizeInternalRedirectPath("https://evil.example/steal")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("\\evil")).toBe("/dashboard");

    expect(getGoogleAuthStartUrl("/vocabulary")).toBe("/auth/google?next=%2Fvocabulary");
    expect(getGoogleAuthStartUrl("https://evil.example")).toBe("/auth/google?next=%2Fdashboard");
  });

  it("renders 'Tiếp tục với Google' and email divider on /login and /register without faking OAuth in Mock Mode", async () => {
    await renderAuthRoute("/login");
    const loginGoogleBtn = await screen.findByRole("button", { name: /Tiếp tục với Google/i });
    expect(loginGoogleBtn).toBeInTheDocument();
    expect(screen.getByText("Hoặc tiếp tục với email")).toBeInTheDocument();

    fireEvent.click(loginGoogleBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/NestJS Backend/i);

    cleanup();

    await renderAuthRoute("/register");
    const registerGoogleBtn = await screen.findByRole("button", { name: /Tiếp tục với Google/i });
    expect(registerGoogleBtn).toBeInTheDocument();
    expect(screen.getByText("Hoặc tiếp tục với email")).toBeInTheDocument();
  });

  it("protects routes in API Mode when unauthenticated and hydrates access token in memory on refresh", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/health")) {
        return new Response(
          JSON.stringify({
            ok: true,
            databaseConfigured: true,
            databaseConnected: true,
            googleOAuthConfigured: true,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.endsWith("/api/auth/refresh")) {
        return new Response(JSON.stringify({ message: "Unauthorized" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const dashRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: () => (
        <ProtectedRoute>
          <div>Private Dashboard</div>
        </ProtectedRoute>
      ),
    });
    const queryClient = new QueryClient();
    const router = createRouter({
      routeTree: rootRoute.addChildren([dashRoute]),
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider forceMode="api">
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Vui lòng đăng nhập để tiếp tục/i)).toBeInTheDocument();
    expect(screen.queryByText("Private Dashboard")).not.toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  });
});
