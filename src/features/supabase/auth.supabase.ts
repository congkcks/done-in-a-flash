import type { TypedSupabaseClient } from "@/features/supabase/client";
import type { LearningLevel } from "@/features/shared/types";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
}

export interface AuthActionResult {
  ok: boolean;
  error: string | null;
  requiresEmailConfirmation?: boolean;
  user?: AuthUser | null;
}

export function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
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

export function toAuthUser(user: {
  id: string;
  email?: string | undefined;
  email_confirmed_at?: string | undefined;
  user_metadata?: Record<string, unknown> | undefined;
}): AuthUser {
  const email = user.email ?? "";
  const rawName = user.user_metadata?.["display_name"];
  const displayName =
    typeof rawName === "string" && rawName.trim().length > 0
      ? rawName.trim()
      : email.split("@")[0] || "Học viên VocabUp";

  return {
    id: user.id,
    email,
    displayName,
    emailConfirmed: Boolean(user.email_confirmed_at),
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
