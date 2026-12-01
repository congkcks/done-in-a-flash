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

import { AuthProvider } from "@/features/auth/auth-context";
import { RepositoryProvider } from "@/features/repositories";
import {
  mapSupabaseAuthError,
  signInWithGoogleSupabase,
  toAuthUser,
} from "@/features/supabase/auth.supabase";
import type { TypedSupabaseClient } from "@/features/supabase/client";
import {
  getAuthCallbackUrl,
  sanitizeInternalRedirectPath,
} from "@/features/supabase/config";
import { hydrateCloudUser } from "@/features/supabase/sync.service";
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

describe("Google OAuth integration, safety, and UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("extracts Google full_name and sanitized avatar_url in toAuthUser", () => {
    const googleUser = toAuthUser({
      id: "uuid-123",
      email: "learner@gmail.com",
      email_confirmed_at: "2026-12-01T00:00:00Z",
      app_metadata: { provider: "google" },
      user_metadata: {
        full_name: "Nguyễn Minh Anh",
        avatar_url: "https://lh3.googleusercontent.com/a/photo=s96-c",
        role: "admin",
      },
    });

    expect(googleUser.id).toBe("uuid-123");
    expect(googleUser.displayName).toBe("Nguyễn Minh Anh");
    expect(googleUser.avatarUrl).toBe("https://lh3.googleusercontent.com/a/photo=s96-c");
    expect(googleUser.provider).toBe("google");
    expect("role" in googleUser).toBe(false);

    const unsafeAvatarUser = toAuthUser({
      id: "uuid-456",
      email: "test@gmail.com",
      user_metadata: {
        name: "Test User",
        picture: "javascript:alert(1)",
      },
    });
    expect(unsafeAvatarUser.displayName).toBe("Test User");
    expect(unsafeAvatarUser.avatarUrl).toBeNull();
  });

  it("maps Google OAuth errors and account linking conflicts cleanly", () => {
    expect(mapSupabaseAuthError("access_denied: User denied access")).toContain("hủy");
    expect(mapSupabaseAuthError("popup_closed_by_user")).toContain("đóng");
    expect(mapSupabaseAuthError("identity_already_exists")).toContain("liên kết");
    expect(mapSupabaseAuthError("email_exists")).toContain("tồn tại");
    expect(mapSupabaseAuthError("provider_email_needs_verification")).toContain("xác minh");
    expect(mapSupabaseAuthError("invalid flow state")).toContain("hết hạn");
  });

  it("sanitizes post-OAuth internal redirects and rejects external open redirects", () => {
    expect(sanitizeInternalRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/vocabulary?level=A1")).toBe("/vocabulary?level=A1");
    expect(sanitizeInternalRedirectPath("https://evil.example/steal")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("\\evil")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("javascript:alert(1)")).toBe("/dashboard");

    const callbackUrl = getAuthCallbackUrl("/vocabulary", "https://vocabup.io.vn");
    expect(callbackUrl).toContain("/auth/callback");
  });

  it("calls supabase.auth.signInWithOAuth with provider=google and centralized redirectTo", async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: "https://accounts.google.com/o/oauth2/v2/auth?..." },
      error: null,
    });
    const fakeClient = {
      auth: { signInWithOAuth },
    } as unknown as TypedSupabaseClient;

    const result = await signInWithGoogleSupabase(fakeClient, "https://vocabup.io.vn/auth/callback");

    expect(result).toEqual({ ok: true, error: null });
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://vocabup.io.vn/auth/callback",
        queryParams: {
          access_type: "online",
          prompt: "select_account",
        },
      },
    });
  });

  it("renders 'Tiếp tục với Google' and email divider on /login and /register without faking OAuth in Mock Mode", async () => {
    await renderAuthRoute("/login");
    const loginGoogleBtn = await screen.findByRole("button", { name: /Tiếp tục với Google/i });
    expect(loginGoogleBtn).toBeInTheDocument();
    expect(screen.getByText("Hoặc tiếp tục với email")).toBeInTheDocument();

    fireEvent.click(loginGoogleBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Supabase Auth/i);

    cleanup();

    await renderAuthRoute("/register");
    const registerGoogleBtn = await screen.findByRole("button", { name: /Tiếp tục với Google/i });
    expect(registerGoogleBtn).toBeInTheDocument();
    expect(screen.getByText("Hoặc tiếp tục với email")).toBeInTheDocument();
  });

  it("enriches first-time Google profile without overwriting customized profiles on later logins", async () => {
    const updateEq = vi.fn(() => ({
      select: () => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "u-1",
            display_name: "Nguyễn Minh Anh",
            avatar_url: "https://lh3.googleusercontent.com/avatar.png",
            english_level: "A1",
            target_level: "B1",
            learning_purpose: "general",
            timezone: "Asia/Ho_Chi_Minh",
            onboarding_completed: false,
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
          },
          error: null,
        }),
      }),
    }));
    const updateMock = vi.fn(() => ({ eq: updateEq }));

    const makeChain = (data: unknown) => {
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => Promise.resolve({ data, error: null }),
        maybeSingle: () => Promise.resolve({ data, error: null }),
        then: (resolve: (val: { data: unknown; error: null }) => unknown) =>
          Promise.resolve({ data, error: null }).then(resolve),
      };
      return chain;
    };

    const existingTriggerRow = {
      id: "u-1",
      display_name: "minhanh",
      avatar_url: null,
      english_level: "A1",
      target_level: "B1",
      learning_purpose: "general",
      timezone: "Asia/Ho_Chi_Minh",
      onboarding_completed: false,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const clientFirstLogin = {
      from: (table: string) => {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: existingTriggerRow, error: null }),
              }),
            }),
            update: updateMock,
          };
        }
        return makeChain(table === "user_preferences" ? null : []);
      },
    } as unknown as TypedSupabaseClient;

    const snap1 = await hydrateCloudUser(clientFirstLogin, "u-1", "minhanh@gmail.com", {
      displayName: "Nguyễn Minh Anh",
      avatarUrl: "https://lh3.googleusercontent.com/avatar.png",
    });

    expect(updateMock).toHaveBeenCalledWith({
      display_name: "Nguyễn Minh Anh",
      avatar_url: "https://lh3.googleusercontent.com/avatar.png",
    });
    expect(snap1.profile.displayName).toBe("Nguyễn Minh Anh");
    expect(snap1.profile.avatarUrl).toBe("https://lh3.googleusercontent.com/avatar.png");

    // Second login where user customized display_name & completed onboarding -> must NOT overwrite
    const updateMock2 = vi.fn();
    const customizedRow = {
      ...existingTriggerRow,
      display_name: "Custom Learner Name",
      avatar_url: "https://custom.cdn/avatar.png",
      onboarding_completed: true,
    };
    const clientSecondLogin = {
      from: (table: string) => {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: customizedRow, error: null }),
              }),
            }),
            update: updateMock2,
          };
        }
        return makeChain(table === "user_preferences" ? null : []);
      },
    } as unknown as TypedSupabaseClient;

    const snap2 = await hydrateCloudUser(clientSecondLogin, "u-1", "minhanh@gmail.com", {
      displayName: "Nguyễn Minh Anh",
      avatarUrl: "https://lh3.googleusercontent.com/avatar.png",
    });

    expect(updateMock2).not.toHaveBeenCalled();
    expect(snap2.profile.displayName).toBe("Custom Learner Name");
    expect(snap2.profile.avatarUrl).toBe("https://custom.cdn/avatar.png");
    await waitFor(() => expect(snap2.hydrated).toBe(true));
  });
});
