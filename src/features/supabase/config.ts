export type AppOperatingMode = "mock" | "supabase" | "error";

export interface SupabaseEnvInput {
  url?: string | undefined;
  publishableKey?: string | undefined;
  anonKey?: string | undefined;
  appUrl?: string | undefined;
}

export interface SupabaseConfigStatus {
  mode: AppOperatingMode;
  url: string | null;
  key: string | null;
  isConfigured: boolean;
  error: string | null;
  keySource: "publishable" | "anon" | "none";
}

const PLACEHOLDER_MARKERS = ["YOUR_PROJECT", "YOUR_PUBLISHABLE_KEY", "YOUR_ANON_KEY", "example.supabase.co"];

function isPlaceholder(value: string): boolean {
  const upper = value.toUpperCase();
  return PLACEHOLDER_MARKERS.some((marker) => upper.includes(marker.toUpperCase()));
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:") return parsed.hostname.length > 0;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function readViteSupabaseEnv(): SupabaseEnvInput {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return {
    url: env["VITE_SUPABASE_URL"],
    publishableKey: env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    anonKey: env["VITE_SUPABASE_ANON_KEY"],
    appUrl: env["VITE_APP_URL"],
  };
}

/**
 * Resolves a safe internal path to redirect to after authentication.
 * Rejects external URLs, protocol-relative paths (`//...`), and control/backslash characters.
 */
export function sanitizeInternalRedirectPath(
  rawPath: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "https://vocabup.local");
    if (parsed.origin !== "https://vocabup.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function resolveAppOrigin(overrideAppUrl?: string): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }
  const candidate = (overrideAppUrl ?? readViteSupabaseEnv().appUrl ?? "").trim();
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed VITE_APP_URL
    }
  }
  return "";
}

export function getAuthCallbackUrl(nextPath?: string, overrideAppUrl?: string): string | undefined {
  const origin = resolveAppOrigin(overrideAppUrl);
  if (!origin) return undefined;
  const url = new URL("/auth/callback", origin);
  if (nextPath) {
    const safeNext = sanitizeInternalRedirectPath(nextPath, "");
    if (safeNext && safeNext !== "/dashboard") {
      url.searchParams.set("next", safeNext);
    }
  }
  return url.toString();
}

export function getPasswordResetRedirectUrl(overrideAppUrl?: string): string | undefined {
  const origin = resolveAppOrigin(overrideAppUrl);
  return origin ? `${origin}/reset-password` : undefined;
}

/**
 * Resolves the active backend mode purely from public environment variables.
 * - Both empty -> "mock"
 * - Valid URL + key -> "supabase"
 * - Partial or malformed -> "error" (never silently falls back to mock auth)
 */
export function resolveSupabaseConfig(input: SupabaseEnvInput = readViteSupabaseEnv()): SupabaseConfigStatus {
  const rawUrl = input.url?.trim() ?? "";
  const rawPublishable = input.publishableKey?.trim() ?? "";
  const rawAnon = input.anonKey?.trim() ?? "";

  const effectiveKey = rawPublishable || rawAnon;
  const keySource: SupabaseConfigStatus["keySource"] = rawPublishable
    ? "publishable"
    : rawAnon
      ? "anon"
      : "none";

  if (!rawUrl && !effectiveKey) {
    return {
      mode: "mock",
      url: null,
      key: null,
      isConfigured: false,
      error: null,
      keySource: "none",
    };
  }

  if (!rawUrl || !effectiveKey) {
    return {
      mode: "error",
      url: rawUrl || null,
      key: effectiveKey || null,
      isConfigured: false,
      error:
        "Cấu hình Supabase chưa đầy đủ: cần cả VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY (hoặc VITE_SUPABASE_ANON_KEY).",
      keySource,
    };
  }

  if (isPlaceholder(rawUrl) || isPlaceholder(effectiveKey)) {
    return {
      mode: "error",
      url: rawUrl,
      key: effectiveKey,
      isConfigured: false,
      error:
        "Biến môi trường Supabase vẫn đang dùng giá trị mẫu. Vui lòng cập nhật URL và Publishable Key thật trong .env.local.",
      keySource,
    };
  }

  if (!isValidSupabaseUrl(rawUrl)) {
    return {
      mode: "error",
      url: rawUrl,
      key: effectiveKey,
      isConfigured: false,
      error: "VITE_SUPABASE_URL không hợp lệ (cần URL HTTPS hợp lệ hoặc localhost cho môi trường dev).",
      keySource,
    };
  }

  if (effectiveKey.toLowerCase().includes("service_role")) {
    return {
      mode: "error",
      url: null,
      key: null,
      isConfigured: false,
      error:
        "Phát hiện từ khóa service_role ở phía trình duyệt. Tuyệt đối không cấu hình secret/service_role key cho VITE_SUPABASE_*.",
      keySource,
    };
  }

  return {
    mode: "supabase",
    url: rawUrl,
    key: effectiveKey,
    isConfigured: true,
    error: null,
    keySource,
  };
}
