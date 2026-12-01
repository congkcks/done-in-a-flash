import type { TypedSupabaseClient } from "@/features/supabase/client";
import type { LearningLevel } from "@/features/shared/types";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
  avatarUrl?: string | null;
  provider?: string;
}

export interface AuthActionResult {
  ok: boolean;
  error: string | null;
  requiresEmailConfirmation?: boolean;
  user?: AuthUser | null;
}

export function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("access_denied") ||
    lower.includes("user denied") ||
    lower.includes("consent")
  ) {
    return "Bạn đã hủy quá trình đăng nhập Google hoặc chưa cấp quyền truy cập.";
  }
  if (lower.includes("popup_closed") || lower.includes("cancelled")) {
    return "Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.";
  }
  if (lower.includes("identity_already_exists") || lower.includes("already linked")) {
    return "Tài khoản Google này đã được liên kết với một tài khoản VocabUp khác.";
  }
  if (lower.includes("email_exists") || lower.includes("manual linking")) {
    return "Email này đã tồn tại trong hệ thống. Vui lòng đăng nhập bằng email và mật khẩu để liên kết tài khoản an toàn.";
  }
  if (lower.includes("provider_email_needs_verification")) {
    return "Email Google của bạn chưa được xác minh. Vui lòng xác minh email trước khi đăng nhập.";
  }
  if (
    lower.includes("invalid flow state") ||
    lower.includes("code verifier") ||
    lower.includes("oauth")
  ) {
    return "Phiên xác thực Google đã hết hạn hoặc không hợp lệ. Vui lòng thử đăng nhập lại.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Email hoặc mật khẩu không chính xác.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email chưa được xác nhận. Vui lòng kiểm tra hộp thư để kích hoạt tài khoản.";
  }
  if (lower.includes("user already registered")) {
    return "Email này đã được đăng ký. Hãy đăng nhập hoặc khôi phục mật khẩu.";
  }
  if (lower.includes("password should be at least")) {
    return "Mật khẩu cần có ít nhất 6 ký tự.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.";
  }
  if (lower.includes("jwt expired") || lower.includes("session") || lower.includes("refresh_token")) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  return message;
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function toAuthUser(user: {
  id: string;
  email?: string | undefined;
  email_confirmed_at?: string | undefined;
  app_metadata?: Record<string, unknown> | undefined;
  user_metadata?: Record<string, unknown> | undefined;
}): AuthUser {
  const email = user.email ?? "";
  const meta = user.user_metadata ?? {};
  const rawName = meta["display_name"] ?? meta["full_name"] ?? meta["name"];
  const displayName =
    typeof rawName === "string" && rawName.trim().length > 0
      ? rawName.trim()
      : email.split("@")[0] || "Học viên VocabUp";

  const avatarUrl = sanitizeAvatarUrl(meta["avatar_url"] ?? meta["picture"]);
  const provider =
    typeof user.app_metadata?.["provider"] === "string"
      ? user.app_metadata["provider"]
      : "email";

  return {
    id: user.id,
    email,
    displayName,
    emailConfirmed: Boolean(user.email_confirmed_at),
    avatarUrl,
    provider,
  };
}

export async function signInWithSupabase(
  client: TypedSupabaseClient,
  email: string,
  password: string,
): Promise<AuthActionResult> {
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }

  return {
    ok: true,
    error: null,
    user: data.user ? toAuthUser(data.user) : null,
  };
}

export async function signInWithGoogleSupabase(
  client: TypedSupabaseClient,
  redirectTo?: string,
): Promise<AuthActionResult> {
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      ...(redirectTo ? { redirectTo } : {}),
      queryParams: {
        access_type: "online",
        prompt: "select_account",
      },
    },
  });

  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }

  if (!data?.url) {
    return {
      ok: false,
      error: "Không thể khởi tạo phiên đăng nhập Google. Vui lòng kiểm tra cấu hình Provider trong Supabase.",
    };
  }

  return { ok: true, error: null };
}

export async function signUpWithSupabase(
  client: TypedSupabaseClient,
  params: {
    email: string;
    password: string;
    displayName: string;
    preferredLevel: LearningLevel;
    redirectTo?: string;
  },
): Promise<AuthActionResult> {
  const { data, error } = await client.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      ...(params.redirectTo ? { emailRedirectTo: params.redirectTo } : {}),
      data: {
        display_name: params.displayName.trim(),
        english_level: params.preferredLevel,
      },
    },
  });

  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }

  const needsConfirmation = Boolean(data.user && !data.session);
  return {
    ok: true,
    error: null,
    requiresEmailConfirmation: needsConfirmation,
    user: data.user ? toAuthUser(data.user) : null,
  };
}

export async function signOutFromSupabase(client: TypedSupabaseClient): Promise<AuthActionResult> {
  const { error } = await client.auth.signOut();
  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }
  return { ok: true, error: null };
}

export async function sendSupabasePasswordReset(
  client: TypedSupabaseClient,
  email: string,
  redirectTo?: string,
): Promise<AuthActionResult> {
  const { error } = await client.auth.resetPasswordForEmail(
    email.trim(),
    redirectTo ? { redirectTo } : undefined,
  );
  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }
  return { ok: true, error: null };
}

export async function updateSupabasePassword(
  client: TypedSupabaseClient,
  newPassword: string,
): Promise<AuthActionResult> {
  const { data, error } = await client.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }
  return {
    ok: true,
    error: null,
    user: data.user ? toAuthUser(data.user) : null,
  };
}
