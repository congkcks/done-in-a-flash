export type AppOperatingMode = "mock" | "api" | "error";

export interface ApiEnvInput {
  apiUrl?: string | undefined;
  authMode?: string | undefined;
  isTest?: boolean | undefined;
}

export interface ApiConfigStatus {
  mode: AppOperatingMode;
  apiBaseUrl: string;
  error: string | null;
}

export function readViteApiEnv(): ApiEnvInput {
  const env = (import.meta.env ?? {}) as Record<string, string | boolean | undefined>;
  const rawApiUrl = typeof env["VITE_API_URL"] === "string" ? env["VITE_API_URL"] : undefined;
  const rawAuthMode =
    typeof env["VITE_AUTH_MODE"] === "string" ? env["VITE_AUTH_MODE"] : undefined;
  const isTest = env["MODE"] === "test" || Boolean(env["VITEST"]);

  return {
    apiUrl: rawApiUrl,
    authMode: rawAuthMode,
    isTest,
  };
}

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

export function resolveApiConfig(input: ApiEnvInput = readViteApiEnv()): ApiConfigStatus {
  const rawMode = input.authMode?.trim().toLowerCase();
  const rawUrl = input.apiUrl?.trim() ?? "";

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return {
          mode: "error",
          apiBaseUrl: "",
          error: "VITE_API_URL không hợp lệ (cần http:// hoặc https://).",
        };
      }
    } catch {
      return {
        mode: "error",
        apiBaseUrl: "",
        error: "VITE_API_URL không hợp lệ.",
      };
    }
  }

  if (rawMode === "mock" || (input.isTest && rawMode !== "api")) {
    return {
      mode: "mock",
      apiBaseUrl: rawUrl.replace(/\/+$/, ""),
      error: null,
    };
  }

  return {
    mode: "api",
    apiBaseUrl: rawUrl.replace(/\/+$/, ""),
    error: null,
  };
}

export function getGoogleAuthStartUrl(nextPath = "/dashboard"): string {
  const { apiBaseUrl } = resolveApiConfig();
  const safeNext = sanitizeInternalRedirectPath(nextPath, "/dashboard");
  return `${apiBaseUrl}/auth/google?next=${encodeURIComponent(safeNext)}`;
}
