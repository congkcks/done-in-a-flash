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
  hydrateDemoAuth,
  registerDemo,
  signInDemo,
  signOutDemo,
  subscribeDemoAuth,
} from "@/features/shared/demo-auth";
import type { LearningLevel } from "@/features/shared/types";
import {
  sendSupabasePasswordReset,
  signInWithGoogleSupabase,
  signInWithSupabase,
  signOutFromSupabase,
  signUpWithSupabase,
  toAuthUser,
  updateSupabasePassword,
  type AuthActionResult,
  type AuthUser,
} from "@/features/supabase/auth.supabase";
import {
  createSupabaseBrowserClient,
  diagnoseSupabaseConnection,
  getSupabaseConfig,
} from "@/features/supabase/client";
import {
  getAuthCallbackUrl,
  getPasswordResetRedirectUrl,
  type AppOperatingMode,
} from "@/features/supabase/config";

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
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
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
  const config = getSupabaseConfig();
  const effectiveMode: AppOperatingMode = forceMode ?? config.mode;
  const [mode] = useState<AppOperatingMode>(effectiveMode);
  const [status, setStatus] = useState<AuthLifecycleStatus>(
    effectiveMode === "error"
      ? "error"
      : effectiveMode === "supabase"
        ? "loading"
        : "unauthenticated",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(
    effectiveMode === "error" ? config.error : null,
  );
  const [schemaReady, setSchemaReady] = useState<boolean>(effectiveMode === "mock");

  const initSupabase = useCallback(async () => {
    const client = createSupabaseBrowserClient();
    if (!client) {
      setStatus("error");
      setError(getSupabaseConfig().error ?? "Cấu hình Supabase không hợp lệ.");
      return;
    }

    setStatus("loading");
    setError(null);

    const diag = await diagnoseSupabaseConnection(client);
    setSchemaReady(diag.schemaReady);
    if (!diag.connected) {
      setStatus("error");
      setError(diag.error);
      return;
    }

    const { data, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) {
      setStatus("error");
      setError(sessionErr.message);
      return;
    }

    if (data.session?.user) {
      setUser(toAuthUser(data.session.user));
      setStatus("authenticated");
    } else {
      setUser(null);
      setStatus("unauthenticated");
    }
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

    const client = createSupabaseBrowserClient();
    if (!client) return;

    void initSupabase();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(toAuthUser(session.user));
        setStatus("authenticated");
        setError(null);
      } else {
        setUser(null);
        setStatus("unauthenticated");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [mode, config.error, initSupabase]);

  const signIn = useCallback(
    async (email: string, password: string, name?: string): Promise<AuthActionResult> => {
      if (mode === "error") {
        return { ok: false, error: error ?? "Cấu hình Supabase bị lỗi." };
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

      const client = createSupabaseBrowserClient();
      if (!client) {
        return { ok: false, error: "Không thể kết nối Supabase." };
      }
      const res = await signInWithSupabase(client, email, password);
      if (res.ok && res.user) {
        setUser(res.user);
        setStatus("authenticated");
      }
      return res;
    },
    [mode, error],
  );

  const signInWithGoogle = useCallback(
    async (nextPath?: string): Promise<AuthActionResult> => {
      if (mode === "error") {
        return { ok: false, error: error ?? "Cấu hình Supabase bị lỗi." };
      }
      if (mode === "mock") {
        return {
          ok: false,
          error:
            "Đăng nhập bằng Google chỉ khả dụng khi kết nối Supabase Auth (cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY).",
        };
      }

      const client = createSupabaseBrowserClient();
      if (!client) {
        return { ok: false, error: "Không thể kết nối Supabase." };
      }

      const redirectTo = getAuthCallbackUrl(nextPath);
      return signInWithGoogleSupabase(client, redirectTo);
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
        return { ok: false, error: error ?? "Cấu hình Supabase bị lỗi." };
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

      const client = createSupabaseBrowserClient();
      if (!client) {
        return { ok: false, error: "Không thể kết nối Supabase." };
      }
      const redirectTo = getAuthCallbackUrl();
      const res = await signUpWithSupabase(client, {
        email: params.email,
        password: params.password,
        displayName: params.name,
        preferredLevel: params.preferredLevel,
        ...(redirectTo ? { redirectTo } : {}),
      });
      if (res.ok && res.user && !res.requiresEmailConfirmation) {
        setUser(res.user);
        setStatus("authenticated");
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
    const client = createSupabaseBrowserClient();
    if (!client) return { ok: false, error: "Không thể kết nối Supabase." };
    const res = await signOutFromSupabase(client);
    if (res.ok) {
      setUser(null);
      setStatus("unauthenticated");
    }
    return res;
  }, [mode]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (mode === "mock") {
        return {
          ok: true,
          error: null,
        };
      }
      const client = createSupabaseBrowserClient();
      if (!client) return { ok: false, error: "Không thể kết nối Supabase." };
      return sendSupabasePasswordReset(client, email, getPasswordResetRedirectUrl());
    },
    [mode],
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      if (mode === "mock") {
        return { ok: true, error: null };
      }
      const client = createSupabaseBrowserClient();
      if (!client) return { ok: false, error: "Không thể kết nối Supabase." };
      return updateSupabasePassword(client, newPassword);
    },
    [mode],
  );

  const retryConnection = useCallback(async () => {
    if (mode === "supabase") {
      await initSupabase();
    }
  }, [mode, initSupabase]);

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
 * Guards authenticated workspace routes in Supabase Mode.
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
          <h1 className="font-display text-xl font-bold">Lỗi kết nối Supabase</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error ?? "Không thể kết nối hoặc cấu hình Supabase chưa hợp lệ."}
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
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="dashboard-card p-8 text-center" role="status">
          <Loader2 className="mx-auto mb-3 size-7 animate-spin text-primary" aria-hidden="true" />
          <p className="font-display text-base font-semibold">Đang khôi phục phiên đăng nhập...</p>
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
            Ứng dụng đang chạy ở chế độ Supabase Cloud. Đăng nhập để đồng bộ tiến độ học tập, sổ
            tay và lộ trình cá nhân của bạn.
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
