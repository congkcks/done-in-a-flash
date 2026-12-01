import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, KeyRound, Sparkles } from "lucide-react";

import { AuthEmailDivider, GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "VocabUp — Đăng nhập" },
      { name: "description", content: "Đăng nhập vào không gian học từ vựng VocabUp." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { mode, signIn, signInWithGoogle, requestPasswordReset, error: authError } = useAuth();
  const [email, setEmail] = useState(mode === "mock" ? "minhanh@vocabup.demo" : "");
  const [password, setPassword] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(
    null,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    if (forgotMode) {
      const res = await requestPasswordReset(email);
      setSubmitting(false);
      if (res.ok) {
        setFeedback({
          type: "success",
          text:
            mode === "supabase"
              ? "Đã gửi email đặt lại mật khẩu. Vui lòng kiểm tra hộp thư của bạn."
              : "Chế độ cục bộ không yêu cầu email đặt lại mật khẩu.",
        });
      } else {
        setFeedback({ type: "error", text: res.error ?? "Không thể gửi yêu cầu khôi phục." });
      }
      return;
    }

    const res = await signIn(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setFeedback({ type: "error", text: res.error ?? "Đăng nhập thất bại." });
      return;
    }
    void navigate({ to: "/dashboard" });
  }

  async function handleQuickDemo() {
    setSubmitting(true);
    const res = await signIn("minhanh@vocabup.demo", "", "Minh Anh");
    setSubmitting(false);
    if (res.ok) {
      void navigate({ to: "/dashboard" });
    }
  }

  async function handleGoogleSignIn() {
    setFeedback(null);
    setGoogleLoading(true);
    const res = await signInWithGoogle("/dashboard");
    if (!res.ok) {
      setGoogleLoading(false);
      setFeedback({
        type: "error",
        text: res.error ?? "Không thể kết nối tới Google Sign-In.",
      });
    }
  }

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
        <div className="dashboard-card w-full max-w-md p-6 sm:p-8">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              {mode === "supabase" ? "Đăng nhập Supabase Cloud" : "Phiên học mô phỏng cục bộ"}
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold">
              {forgotMode ? "Khôi phục mật khẩu" : "Chào mừng bạn quay lại"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {forgotMode
                ? "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu."
                : mode === "supabase"
                  ? "Đăng nhập bằng tài khoản Supabase để đồng bộ lộ trình, sổ tay và SRS trên mọi thiết bị."
                  : "Chọn hồ sơ cục bộ theo email để tách riêng tiến độ học trên trình duyệt này."}
            </p>
          </div>

          {authError || feedback ? (
            <div
              role="alert"
              className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
                feedback?.type === "success"
                  ? "border-primary/30 bg-sage-soft text-primary"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {feedback?.text ?? authError}
            </div>
          ) : null}

          {!forgotMode ? (
            <>
              <GoogleAuthButton
                loading={googleLoading}
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
              />
              <AuthEmailDivider />
            </>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium">
                Email
              </label>
              <Input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
              />
            </div>

            {!forgotMode ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-sm font-medium">
                    {mode === "supabase" ? "Mật khẩu" : "Mật khẩu (tùy chọn cho chế độ cục bộ)"}
                  </label>
                  {mode === "supabase" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setFeedback(null);
                      }}
                      className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-primary hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  ) : null}
                </div>
                <Input
                  id="login-password"
                  type="password"
                  required={mode === "supabase"}
                  value={password}
                  placeholder="••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {forgotMode ? (
                <>
                  <KeyRound className="size-4" aria-hidden="true" />
                  {submitting ? "Đang gửi..." : "Gửi liên kết đặt lại mật khẩu"}
                </>
              ) : (
                <>
                  {submitting ? "Đang đăng nhập..." : "Đăng nhập vào Dashboard"}{" "}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          {forgotMode ? (
            <Button
              type="button"
              variant="ghost"
              className="mt-3 w-full"
              onClick={() => {
                setForgotMode(false);
                setFeedback(null);
              }}
            >
              Quay lại đăng nhập
            </Button>
          ) : mode === "mock" ? (
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={submitting}
                onClick={() => void handleQuickDemo()}
              >
                Vào nhanh với tài khoản mẫu Minh Anh
              </Button>
            </div>
          ) : null}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Chưa có tài khoản?{" "}
            <Link
              to="/register"
              className="font-semibold text-primary no-underline hover:underline"
            >
              Đăng ký miễn phí
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
