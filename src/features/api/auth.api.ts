import { resolveApiConfig } from "@/features/api/config";
import {
  apiRequest,
  clearAccessToken,
  refreshSessionSingleFlight,
  setAccessToken,
} from "@/features/api/http-client";
import type { LearningLevel } from "@/features/shared/types";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
  avatarUrl?: string | null;
  providers?: string[];
  hasPassword?: boolean;
}

export interface AuthActionResult {
  ok: boolean;
  error: string | null;
  requiresEmailConfirmation?: boolean;
  user?: AuthUser | null;
}

export interface BackendHealthStatus {
  ok: boolean;
  databaseConfigured: boolean;
  databaseConnected: boolean;
  googleOAuthConfigured: boolean;
  error?: string;
}

interface AuthSessionResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl?: string | null;
    emailVerified?: boolean;
    providers?: string[];
    hasPassword?: boolean;
  };
}

function toAuthUser(raw: AuthSessionResponse["user"]): AuthUser {
  return {
    id: raw.id,
    email: raw.email,
    displayName: raw.displayName || raw.email.split("@")[0] || "Học viên VocabUp",
    emailConfirmed: Boolean(raw.emailVerified),
    avatarUrl: raw.avatarUrl ?? null,
    ...(raw.providers ? { providers: raw.providers } : {}),
    ...(raw.hasPassword !== undefined ? { hasPassword: raw.hasPassword } : {}),
  };
}

export function mapApiAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("google_not_configured")) {
    return "Google OAuth chưa được cấu hình trên máy chủ (thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).";
  }
  if (lower.includes("invalid_oauth_state")) {
    return "Phiên xác thực Google (OAuth state) không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.";
  }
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
  if (lower.includes("email_exists_unverified")) {
    return "Email này đã được đăng ký nhưng chưa xác minh. Vui lòng đăng nhập bằng mật khẩu để tránh rủi ro bảo mật.";
  }
  if (lower.includes("provider_email_needs_verification")) {
    return "Email Google của bạn chưa được xác minh nên không thể đăng nhập.";
  }
  if (lower.includes("google_oauth_failed")) {
    return "Đăng nhập Google thất bại. Vui lòng thử lại.";
  }
  return message;
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  const { apiBaseUrl } = resolveApiConfig();
  try {
    const res = await fetch(`${apiBaseUrl}/api/health`, {
      credentials: "include",
    });
    if (!res.ok) {
      return {
        ok: false,
        databaseConfigured: false,
        databaseConnected: false,
        googleOAuthConfigured: false,
        error: `Không thể kết nối máy chủ API (${res.status}).`,
      };
    }
    return (await res.json()) as BackendHealthStatus;
  } catch (err) {
    return {
      ok: false,
      databaseConfigured: false,
      databaseConnected: false,
      googleOAuthConfigured: false,
      error:
        err instanceof Error
          ? `Không thể kết nối tới Backend API: ${err.message}`
          : "Không thể kết nối tới Backend API.",
    };
  }
}

export async function refreshSessionApi(): Promise<
  AuthActionResult & { status?: number }
> {
  const res = await refreshSessionSingleFlight();
  if (res.ok && res.accessToken && res.user) {
    setAccessToken(res.accessToken);
    return { ok: true, error: null, user: toAuthUser(res.user), status: res.status };
  }
  clearAccessToken();
  return {
    ok: false,
    error: res.error ?? "Chưa có phiên đăng nhập.",
    status: res.status,
  };
}

export async function loginWithEmailApi(
  email: string,
  password: string,
): Promise<AuthActionResult> {
  try {
    const data = await apiRequest<AuthSessionResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
      retryOn401: false,
    });
    setAccessToken(data.accessToken);
    return { ok: true, error: null, user: toAuthUser(data.user) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? mapApiAuthError(err.message) : "Đăng nhập thất bại.",
    };
  }
}

export async function registerWithEmailApi(params: {
  email: string;
  password: string;
  displayName: string;
  preferredLevel: LearningLevel;
}): Promise<AuthActionResult> {
  try {
    const data = await apiRequest<AuthSessionResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: params.email.trim(),
        password: params.password,
        displayName: params.displayName.trim(),
        preferredLevel: params.preferredLevel,
      }),
      retryOn401: false,
    });
    setAccessToken(data.accessToken);
    return { ok: true, error: null, user: toAuthUser(data.user) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? mapApiAuthError(err.message) : "Đăng ký thất bại.",
    };
  }
}

export async function logoutApi(): Promise<AuthActionResult> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      retryOn401: false,
    });
  } catch {
    // Always clear client token even if backend cookie already expired
  } finally {
    clearAccessToken();
  }
  return { ok: true, error: null };
}

export async function requestPasswordResetApi(email: string): Promise<AuthActionResult> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
      retryOn401: false,
    });
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể gửi yêu cầu khôi phục mật khẩu.",
    };
  }
}

export async function confirmPasswordResetApi(
  token: string,
  newPassword: string,
): Promise<AuthActionResult> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
      retryOn401: false,
    });
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể đặt lại mật khẩu.",
    };
  }
}

export async function changePasswordApi(
  newPassword: string,
  currentPassword?: string,
): Promise<AuthActionResult> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        newPassword,
        ...(currentPassword ? { currentPassword } : {}),
      }),
    });
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể cập nhật mật khẩu.",
    };
  }
}

export async function deleteAccountApi(): Promise<{ ok: boolean; error: string | null }> {
  try {
    await apiRequest<{ deleted: boolean }>("/api/auth/account", {
      method: "DELETE",
    });
    clearAccessToken();
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể xóa tài khoản.",
    };
  }
}
