import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronRight, MailCheck } from "lucide-react";

import { AuthEmailDivider, GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import { useRepositories } from "@/features/repositories";
import type { LearningLevel } from "@/features/shared/types";

const LEVELS: { value: LearningLevel; label: string }[] = [
  { value: "A1", label: "A1 · Cơ bản" },
  { value: "A2", label: "A2 · Sơ cấp" },
  { value: "B1", label: "B1 · Trung cấp" },
  { value: "TOEIC", label: "TOEIC · Công sở" },
];

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "VocabUp — Bắt đầu học miễn phí" },
      {
        name: "description",
        content: "Tạo tài khoản VocabUp và cá nhân hóa lộ trình từ vựng A1 đến TOEIC.",
      },
    ],
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const { mode, register, signInWithGoogle } = useAuth();
  const { progress } = useRepositories();
  const [name, setName] = useState(mode === "mock" ? "Minh Anh" : "");
  const [email, setEmail] = useState(mode === "mock" ? "minhanh@vocabup.demo" : "");
  const [password, setPassword] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<LearningLevel>("A1");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);

  async function handleGoogleRegister() {
    setErrorText(null);
    setGoogleLoading(true);
    const res = await signInWithGoogle("/dashboard");
    if (!res.ok) {
      setGoogleLoading(false);
      setErrorText(res.error ?? "Không thể khởi tạo đăng ký với Google.");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorText(null);
    setSubmitting(true);

    const res = await register({
      name,
      email,
      password,
      preferredLevel: selectedLevel,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorText(res.error ?? "Đăng ký thất bại.");
      return;
    }

    if (res.requiresEmailConfirmation) {
      setPendingConfirmation(true);
      return;
    }

    if (mode === "mock") {
      progress.hydrate();
      progress.updatePreferences({ preferredLevel: selectedLevel });
    }

    void navigate({ to: "/onboarding" });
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
          {pendingConfirmation ? (
            <div className="py-4 text-center">
              <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-sage-soft text-primary">
                <MailCheck className="size-7" aria-hidden="true" />
              </span>
              <h1 className="font-display text-2xl font-bold">Kiểm tra hộp thư của bạn</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Chúng tôi đã gửi liên kết xác nhận tài khoản tới <strong>{email}</strong>. Sau khi
                xác nhận, bạn sẽ được chuyển đến bước thiết lập lộ trình cá nhân.
              </p>
              <Button asChild className="mt-6 w-full">
                <Link to="/login">Đến trang đăng nhập</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold">Bắt đầu hành trình học từ vựng</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {mode === "api"
                    ? "Tạo tài khoản bằng Google hoặc email để lưu và đồng bộ lộ trình cá nhân hóa."
                    : "Tạo hồ sơ cục bộ và cá nhân hóa lộ trình học từ vựng."}
                </p>
              </div>

              {errorText ? (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                >
                  {errorText}
                </div>
              ) : null}

              <GoogleAuthButton
                loading={googleLoading}
                disabled={submitting}
                onClick={() => void handleGoogleRegister()}
              />
              <AuthEmailDivider />

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label htmlFor="reg-name" className="mb-1.5 block text-sm font-medium">
                    Tên hiển thị
                  </label>
                  <Input
                    id="reg-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Minh Anh"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium">
                    Email
                  </label>
                  <Input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ban@example.com"
                  />
                </div>

                {mode === "api" ? (
                  <div>
                    <label htmlFor="reg-password" className="mb-1.5 block text-sm font-medium">
                      Mật khẩu (tối thiểu 6 ký tự)
                    </label>
                    <Input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                ) : null}

                <div>
                  <span className="mb-2 block text-sm font-medium">Mục tiêu lộ trình ban đầu</span>
                  <div className="grid grid-cols-2 gap-2">
                    {LEVELS.map((lvl) => {
                      const active = selectedLevel === lvl.value;
                      return (
                        <button
                          key={lvl.value}
                          type="button"
                          onClick={() => setSelectedLevel(lvl.value)}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "border-primary bg-sage-soft text-primary"
                              : "border-border bg-card text-foreground hover:bg-muted"
                          }`}
                        >
                          <span>{lvl.label}</span>
                          {active ? <Check className="size-3.5" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Đang tạo tài khoản..." : "Tạo tài khoản & Thiết lập lộ trình"}{" "}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                Đã có tài khoản?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-primary no-underline hover:underline"
                >
                  Đăng nhập ngay
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
