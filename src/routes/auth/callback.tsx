import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { mapApiAuthError, refreshSessionApi } from "@/features/api/auth.api";
import { sanitizeInternalRedirectPath } from "@/features/api/config";
import { hydrateCloudUser } from "@/features/api/sync.service";
import { useAuth } from "@/features/auth/auth-context";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: [{ title: "VocabUp — Xác thực tài khoản" }],
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const { mode, retryConnection } = useAuth();
  const [state, setState] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Đang xác thực phiên đăng nhập...");

  useEffect(() => {
    if (mode !== "api") {
      setState("success");
      setMessage("Chế độ cục bộ đã sẵn sàng.");
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const errParam = searchParams.get("error") ?? searchParams.get("error_description");
    const nextPath = sanitizeInternalRedirectPath(searchParams.get("next"), "/dashboard");

    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (errParam) {
      setState("error");
      setMessage(mapApiAuthError(errParam));
      return;
    }

    let cancelled = false;

    async function completeAuth() {
      const sessionRes = await refreshSessionApi();
      if (!sessionRes.ok || !sessionRes.user) {
        if (!cancelled) {
          setState("error");
          setMessage(
            sessionRes.error ??
              "Không thể khôi phục phiên đăng nhập Google. Vui lòng thử đăng nhập lại.",
          );
        }
        return;
      }

      await retryConnection();
      await hydrateCloudUser(sessionRes.user.id, sessionRes.user.email);

      if (cancelled) return;
      setState("success");
      setMessage("Xác thực thành công! Đang chuyển tới Dashboard...");
      window.setTimeout(() => {
        if (!cancelled) {
          void navigate({ to: nextPath });
        }
      }, 350);
    }

    void completeAuth();

    return () => {
      cancelled = true;
    };
  }, [mode, navigate, retryConnection]);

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
