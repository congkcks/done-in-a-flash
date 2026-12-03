import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Loader2, LockKeyhole, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  changePasswordApi,
  checkBackendHealth,
  confirmPasswordResetApi,
  loginWithEmailApi,
  logoutApi,
  refreshSessionApi,
  registerWithEmailApi,
  requestPasswordResetApi,
  type AuthActionResult,
  type AuthUser,
} from "@/features/api/auth.api";
import {
  getGoogleAuthStartUrl,
  resolveApiConfig,
  type AppOperatingMode,
} from "@/features/api/config";
import { hydrateCloudUser } from "@/features/api/sync.service";
import {
  hydrateDemoAuth,
  registerDemo,
  signInDemo,
  signOutDemo,
  subscribeDemoAuth,
} from "@/features/shared/demo-auth";
import type { LearningLevel } from "@/features/shared/types";
import {
  getVocabularyStoreSnapshot,
  loadVocabularyDataset,
} from "@/features/vocabulary/vocabulary.loader";

export interface SessionRestoreMetrics {
  refreshMs: number;
  healthFallbackMs: number;
  totalAuthMs: number;
  usedHealthFallback: boolean;
  outcome: "authenticated" | "unauthenticated" | "error";
}

let lastSessionRestoreMetrics: SessionRestoreMetrics | null = null;

export function getLastSessionRestoreMetrics(): SessionRestoreMetrics | null {
  return lastSessionRestoreMetrics;
}

export type AuthLifecycleStatus = "loading" | "authenticated" | "unauthenticated" | "error";

export interface AuthContextValue {
  mode: AppOperatingMode;
  status: AuthLifecycleStatus;
  user: AuthUser | null;
  error: string | null;
  schemaReady: boolean;
  signIn: (email: string, password: string, name?: string) => Promise<AuthActionResult>;
  signInWithGoogle: (nextPath?: string) => Promise<AuthActionResult>;
  register: (params: {
    name: string;
    email: string;
    password: string;
    preferredLevel: LearningLevel;
  }) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (
    newPassword: string,
    options?: { currentPassword?: string; resetToken?: string },
  ) => Promise<AuthActionResult>;
  retryConnection: () => Promise<void>;
}

const defaultAuthContext: AuthContextValue = {
  mode: "mock",
  status: "unauthenticated",
  user: null,
  error: null,
  schemaReady: false,
  signIn: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  signInWithGoogle: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  register: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  signOut: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  requestPasswordReset: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  updatePassword: async () => ({ ok: false, error: "AuthProvider chưa được khởi tạo." }),
  retryConnection: async () => {},
};

const AuthContext = createContext<AuthContextValue>(defaultAuthContext);

export function AuthProvider({
  children,
  forceMode,
}: {
  children: ReactNode;
  forceMode?: AppOperatingMode;
}) {
  const config = resolveApiConfig();
  const effectiveMode: AppOperatingMode = forceMode ?? config.mode;
  const [mode] = useState<AppOperatingMode>(effectiveMode);
  const [status, setStatus] = useState<AuthLifecycleStatus>(
    effectiveMode === "error"
      ? "error"
      : effectiveMode === "api"
        ? "loading"
        : "unauthenticated",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(
    effectiveMode === "error" ? config.error : null,
  );
  const [schemaReady, setSchemaReady] = useState<boolean>(effectiveMode === "mock");

  const initApiSession = useCallback(async () => {
    setStatus("loading");
    setError(null);

    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

    // Start preloading public vocabulary JSON in parallel with session restore
    if (getVocabularyStoreSnapshot().status === "idle") {
      void loadVocabularyDataset();
    }

    const sessionRes = await refreshSessionApi();
    const refreshMs = Math.round(nowMs() - t0);

    if (sessionRes.ok && sessionRes.user) {
      setSchemaReady(true);
      // Kick off cloud workspace hydration immediately without waiting for an extra React commit
      void hydrateCloudUser(sessionRes.user.id, sessionRes.user.email);
      setUser(sessionRes.user);
      setStatus("authenticated");
      lastSessionRestoreMetrics = {
        refreshMs,
        healthFallbackMs: 0,
        totalAuthMs: Math.round(nowMs() - t0),
        usedHealthFallback: false,
        outcome: "authenticated",
      };
      return;
    }

    // 401/403 means backend is reachable & DB checked the token, user just isn't signed in
    if (sessionRes.status === 401 || sessionRes.status === 403) {
      setSchemaReady(true);
      setUser(null);
      setStatus("unauthenticated");
      lastSessionRestoreMetrics = {
        refreshMs,
        healthFallbackMs: 0,
        totalAuthMs: Math.round(nowMs() - t0),
        usedHealthFallback: false,
        outcome: "unauthenticated",
      };
      return;
    }

    // Only probe /api/health if /api/auth/refresh failed with network error or 5xx
    const tHealth = nowMs();
    const health = await checkBackendHealth();
    const healthFallbackMs = Math.round(nowMs() - tHealth);
    setSchemaReady(health.databaseConnected);

    if (!health.ok) {
      setStatus("error");
      setError(
        health.error ??
          "Không thể kết nối máy chủ NestJS hoặc cơ sở dữ liệu PostgreSQL (DATABASE_URL).",
      );
      lastSessionRestoreMetrics = {
        refreshMs,
        healthFallbackMs,
        totalAuthMs: Math.round(nowMs() - t0),
        usedHealthFallback: true,
        outcome: "error",
      };
      return;
    }

    setUser(null);
    setStatus("unauthenticated");
    lastSessionRestoreMetrics = {
      refreshMs,
      healthFallbackMs,
      totalAuthMs: Math.round(nowMs() - t0),
      usedHealthFallback: true,
      outcome: "unauthenticated",
    };
  }, []);

  useEffect(() => {
    if (mode === "error") {
      setStatus("error");
      setError(config.error);
      return;
    }

    if (mode === "mock") {
      const syncDemo = () => {
        const session = hydrateDemoAuth();
        if (session.signedIn) {
          setUser({
            id: session.userId,
            email: session.email,
            displayName: session.name,
            emailConfirmed: true,
          });
          setStatus("authenticated");
        } else {
          setUser(null);
          setStatus("unauthenticated");
        }
      };
      syncDemo();
      return subscribeDemoAuth(syncDemo);
    }

    void initApiSession();
    return undefined;
  }, [mode, config.error, initApiSession]);

  const signIn = useCallback(
    async (email: string, password: string, name?: string): Promise<AuthActionResult> => {
      if (mode === "error") {
        return { ok: false, error: error ?? "Cấu hình API bị lỗi." };
      }
      if (mode === "mock") {
        const session = signInDemo(email, name);
        const nextUser: AuthUser = {
          id: session.userId,
          email: session.email,
          displayName: session.name,
          emailConfirmed: true,
        };
        setUser(nextUser);
        setStatus("authenticated");
        return { ok: true, error: null, user: nextUser };
      }

      const res = await loginWithEmailApi(email, password);
      if (res.ok && res.user) {
        setUser(res.user);
        setStatus("authenticated");
        setError(null);
      }
      return res;
    },
    [mode, error],
  );

  const signInWithGoogle = useCallback(
    async (nextPath = "/dashboard"): Promise<AuthActionResult> => {
      if (mode === "error") {
        return { ok: false, error: error ?? "Cấu hình API bị lỗi." };
      }
      if (mode === "mock") {
        return {
          ok: false,
          error:
            "Đăng nhập bằng Google chỉ khả dụng khi chạy với NestJS Backend (tắt chế độ Mock Mode).",
        };
      }

      if (typeof window === "undefined") {
        return { ok: false, error: "Chỉ hỗ trợ đăng nhập Google trên trình duyệt." };
      }

      window.location.assign(getGoogleAuthStartUrl(nextPath));
      return { ok: true, error: null };
    },
    [mode, error],
  );

  const register = useCallback(
    async (params: {
      name: string;
      email: string;
      password: string;
      preferredLevel: LearningLevel;
    }): Promise<AuthActionResult> => {
      if (mode === "error") {
        return { ok: false, error: error ?? "Cấu hình API bị lỗi." };
      }
      if (mode === "mock") {
        const session = registerDemo(params.name, params.email, params.preferredLevel);
        const nextUser: AuthUser = {
          id: session.userId,
          email: session.email,
          displayName: session.name,
          emailConfirmed: true,
        };
        setUser(nextUser);
        setStatus("authenticated");
        return { ok: true, error: null, user: nextUser };
      }

      const res = await registerWithEmailApi({
        email: params.email,
        password: params.password,
        displayName: params.name,
        preferredLevel: params.preferredLevel,
      });
      if (res.ok && res.user) {
        setUser(res.user);
        setStatus("authenticated");
        setError(null);
      }
      return res;
    },
    [mode, error],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (mode === "mock") {
      signOutDemo();
      setUser(null);
      setStatus("unauthenticated");
      return { ok: true, error: null };
    }
    const res = await logoutApi();
    setUser(null);
    setStatus("unauthenticated");
    return res;
  }, [mode]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (mode === "mock") {
        return { ok: true, error: null };
      }
      return requestPasswordResetApi(email);
    },
    [mode],
  );

  const updatePassword = useCallback(
    async (
      newPassword: string,
      options?: { currentPassword?: string; resetToken?: string },
    ): Promise<AuthActionResult> => {
      if (mode === "mock") {
        return { ok: true, error: null };
      }
      if (options?.resetToken) {
        return confirmPasswordResetApi(options.resetToken, newPassword);
      }
      return changePasswordApi(newPassword, options?.currentPassword);
    },
    [mode],
  );

  const retryConnection = useCallback(async () => {
    if (mode === "api") {
      await initApiSession();
    }
  }, [mode, initApiSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode,
      status,
      user,
      error,
      schemaReady,
      signIn,
      signInWithGoogle,
      register,
      signOut,
      requestPasswordReset,
      updatePassword,
      retryConnection,
    }),
    [
      mode,
      status,
      user,
      error,
      schemaReady,
      signIn,
      signInWithGoogle,
      register,
      signOut,
      requestPasswordReset,
      updatePassword,
      retryConnection,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

/**
 * Guards authenticated workspace routes in API Mode.
 * In Mock Mode, preserves local guest access so offline/demo learning works seamlessly.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { mode, status, error, retryConnection } = useAuth();

  if (mode === "error" || status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="dashboard-card w-full max-w-md p-6 text-center sm:p-8" role="alert">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-display text-xl font-bold">Lỗi kết nối máy chủ VocabUp</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error ?? "Không thể kết nối Backend API hoặc cơ sở dữ liệu PostgreSQL."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button type="button" onClick={() => void retryConnection()}>
              <RefreshCw className="size-4" aria-hidden="true" /> Thử lại
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Trang chủ</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "mock") {
    return <>{children}</>;
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
          <div className="mb-6 flex items-center justify-between rounded-xl border border-border bg-card px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="h-7 w-28 animate-pulse rounded-md bg-muted" />
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-sage-soft px-3 py-1.5 text-xs font-medium text-primary" role="status">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              <span>Đang khôi phục phiên đăng nhập...</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="dashboard-card space-y-3 p-5">
                <div className="h-4 w-24 animate-pulse rounded bg-muted" />
                <div className="h-7 w-16 animate-pulse rounded bg-muted" />
                <div className="h-3 w-32 animate-pulse rounded bg-muted/70" />
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="dashboard-card h-56 animate-pulse bg-muted/40 lg:col-span-2" />
            <div className="dashboard-card h-56 animate-pulse bg-muted/40" />
          </div>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="dashboard-card w-full max-w-md p-6 text-center sm:p-8">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-sage-soft text-primary">
            <LockKeyhole className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-display text-xl font-bold">Vui lòng đăng nhập để tiếp tục</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Đăng nhập bằng Google hoặc tài khoản email để đồng bộ tiến độ học tập, sổ tay và lộ trình cá nhân của bạn.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/login">Đăng nhập</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/register">Tạo tài khoản</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
