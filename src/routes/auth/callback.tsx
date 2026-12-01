import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { useRepositories } from "@/features/repositories";
import { createSupabaseBrowserClient } from "@/features/supabase/client";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: [{ title: "VocabUp — Xác thực tài khoản" }],
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const { mode } = useAuth();
  const { personalization } = useRepositories();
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

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const errDesc = params.get("error_description");

    if (errDesc) {
      setState("error");
      setMessage(errDesc);
      return;
    }

    async function completeAuth() {
      if (!client) return;
      if (code) {
        const { error } = await client.auth.exchangeCodeForSession(code);
        if (error) {
          setState("error");
          setMessage(`Xác thực thất bại: ${error.message}`);
          return;
        }
      }

      const { data, error } = await client.auth.getSession();
      if (error || !data.session) {
        setState("error");
        setMessage(error?.message ?? "Không thể khôi phục phiên đăng nhập.");
        return;
      }

      setState("success");
      setMessage("Xác thực thành công! Đang chuyển hướng...");
      const profile = personalization.getProfile();
      window.setTimeout(() => {
        void navigate({ to: profile.onboardingCompleted ? "/dashboard" : "/onboarding" });
      }, 600);
    }

    void completeAuth();
  }, [mode, navigate, personalization]);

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
          <p className="mt-2 text-sm text-muted-foreground">{message}</p>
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
