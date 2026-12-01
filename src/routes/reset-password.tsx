import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

import { VocabUpLogo } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "VocabUp — Đặt lại mật khẩu" }],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }
    if (password !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    const token =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("token") ?? undefined
        : undefined;

    setSubmitting(true);
    const res = await updatePassword(password, token ? { resetToken: token } : undefined);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? "Không thể cập nhật mật khẩu.");
      return;
    }
    setDone(true);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center no-underline" aria-label="VocabUp — Trang chủ">
          <VocabUpLogo size="sm" tone="light" />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/login">
            <ArrowLeft className="size-4" aria-hidden="true" /> Quay lại đăng nhập
          </Link>
        </Button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="dashboard-card w-full max-w-md p-6 sm:p-8">
          {done ? (
            <div className="py-4 text-center">
              <CheckCircle2 className="mx-auto mb-4 size-10 text-primary" aria-hidden="true" />
              <h1 className="font-display text-2xl font-bold">Đã cập nhật mật khẩu</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Mật khẩu mới của bạn đã được lưu an toàn.
              </p>
              <Button type="button" className="mt-6 w-full" onClick={() => void navigate({ to: "/dashboard" })}>
                Tiếp tục vào Dashboard
              </Button>
            </div>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold">Đặt lại mật khẩu mới</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Nhập mật khẩu mới cho tài khoản VocabUp của bạn.
              </p>

              {error ? (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                >
                  {error}
                </div>
              ) : null}

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="new-pw" className="mb-1.5 block text-sm font-medium">
                    Mật khẩu mới
                  </label>
                  <Input
                    id="new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="confirm-pw" className="mb-1.5 block text-sm font-medium">
                    Xác nhận mật khẩu
                  </label>
                  <Input
                    id="confirm-pw"
                    type="password"
                    required
                    minLength={6}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Đang lưu..." : "Cập nhật mật khẩu"}
                </Button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
