import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { mapSupabaseAuthError, toAuthUser } from "@/features/supabase/auth.supabase";
import { createSupabaseBrowserClient } from "@/features/supabase/client";
import { sanitizeInternalRedirectPath } from "@/features/supabase/config";
import { hydrateCloudUser } from "@/features/supabase/sync.service";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: [{ title: "VocabUp — Xác thực tài khoản" }],
  }),
  component: AuthCallbackPage,
});

function readOAuthParams() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const errorCode =
    searchParams.get("error") ??
    searchParams.get("error_code") ??
    hashParams.get("error") ??
    hashParams.get("error_code");
  const errorDescription =
    searchParams.get("error_description") ?? hashParams.get("error_description");
  const code = searchParams.get("code");
  const nextPath = sanitizeInternalRedirectPath(searchParams.get("next"), "/dashboard");

  return { errorCode, errorDescription, code, nextPath };
}

function AuthCallbackPage() {
  const navigate = useNavigate();
  const { mode } = useAuth();
  const [state, setState] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Đang xác thực phiên đăng nhập...");

  useEffect(() => {
    if (mode !== "supabase") {
      setState("success");
      setMessage("Chế độ cục bộ đã sẵn sàng.");
      return;
    }

    const client = createSupabaseBrowserClient();
    if (!client) {
      setState("error");
      setMessage("Không tìm thấy cấu hình Supabase.");
      return;
    }

    const { errorCode, errorDescription, code, nextPath } = readOAuthParams();

    if (errorCode || errorDescription) {
      const combined = [errorCode, errorDescription].filter(Boolean).join(": ");
      setState("error");
      setMessage(mapSupabaseAuthError(combined));
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    let cancelled = false;

    async function completeAuth() {
      if (!client) return;

      // With detectSessionInUrl: true, Supabase initializes PKCE exchange automatically.
      // Check existing/initialized session first before exchanging `code` manually to avoid double-consumption.
      let { data, error } = await client.auth.getSession();

      if (!data.session && code) {
        const exchanged = await client.auth.exchangeCodeForSession(code);
        if (exchanged.error) {
          if (!cancelled) {
            setState("error");
            setMessage(mapSupabaseAuthError(exchanged.error.message));
          }
          return;
        }
        ({ data, error } = await client.auth.getSession());
      }

      if (typeof window !== "undefined" && (window.location.search || window.location.hash)) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (error || !data.session?.user) {
        if (!cancelled) {
          setState("error");
          setMessage(
            error
              ? mapSupabaseAuthError(error.message)
              : "Không thể khôi phục phiên đăng nhập. Vui lòng thử đăng nhập lại.",
          );
        }
        return;
      }

      const authUser = toAuthUser(data.session.user);
      await hydrateCloudUser(client, authUser.id, authUser.email, {
        displayName: authUser.displayName,
        avatarUrl: authUser.avatarUrl ?? null,
      });

      if (cancelled) return;
      setState("success");
      setMessage("Xác thực thành công! Đang chuyển tới Dashboard...");
      window.setTimeout(() => {
        if (!cancelled) {
          void navigate({ to: nextPath });
        }
      }, 450);
    }

    void completeAuth();

    return () => {
      cancelled = true;
    };
  }, [mode, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
          <VocabUpLogo size="sm" tone="light" />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden="true" /> Về trang giới thiệu
          </Link>
        </Button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="dashboard-card w-full max-w-md p-6 text-center sm:p-8">
          {state === "loading" ? (
            <Loader2 className="mx-auto mb-4 size-8 animate-spin text-primary" aria-hidden="true" />
          ) : state === "success" ? (
            <CheckCircle2 className="mx-auto mb-4 size-8 text-primary" aria-hidden="true" />
          ) : (
            <AlertCircle className="mx-auto mb-4 size-8 text-destructive" aria-hidden="true" />
          )}
          <h1 className="font-display text-xl font-bold">Xác thực VocabUp</h1>
          <p className="mt-2 text-sm text-muted-foreground" role={state === "error" ? "alert" : "status"}>
            {message}
          </p>
          {state !== "loading" ? (
            <div className="mt-6 flex justify-center gap-2">
              <Button asChild>
                <Link to={state === "success" ? "/dashboard" : "/login"}>
                  {state === "success" ? "Vào Dashboard" : "Quay lại Đăng nhập"}
                </Link>
              </Button>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
