import { resolveApiConfig } from "@/features/api/config";

export interface RawRefreshResult {
  ok: boolean;
  status: number;
  accessToken: string | null;
  user?: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl?: string | null;
    emailVerified?: boolean;
    providers?: string[];
    hasPassword?: boolean;
  };
  error?: string;
}

let inMemoryAccessToken: string | null = null;
let refreshSessionPromise: Promise<RawRefreshResult> | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      message?: string | string[];
      error?: string;
    };
    if (Array.isArray(payload.message) && payload.message.length > 0) {
      return String(payload.message[0]);
    }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `Yêu cầu API thất bại (${response.status}).`;
}

export async function refreshSessionSingleFlight(): Promise<RawRefreshResult> {
  if (refreshSessionPromise) return refreshSessionPromise;

  refreshSessionPromise = (async (): Promise<RawRefreshResult> => {
    const { apiBaseUrl } = resolveApiConfig();
    try {
      const response = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        inMemoryAccessToken = null;
        return {
          ok: false,
          status: response.status,
          accessToken: null,
          error: await parseErrorMessage(response),
        };
      }
      const data = (await response.json()) as {
        accessToken?: string;
        user?: RawRefreshResult["user"];
      };
      if (typeof data.accessToken === "string" && data.accessToken.length > 0) {
        inMemoryAccessToken = data.accessToken;
        return {
          ok: true,
          status: response.status,
          accessToken: data.accessToken,
          ...(data.user ? { user: data.user } : {}),
        };
      }
      inMemoryAccessToken = null;
      return {
        ok: false,
        status: response.status,
        accessToken: null,
        error: "Phiên đăng nhập không hợp lệ.",
      };
    } catch (err) {
      inMemoryAccessToken = null;
      return {
        ok: false,
        status: 0,
        accessToken: null,
        error: err instanceof Error ? err.message : "Không thể kết nối tới máy chủ.",
      };
    } finally {
      refreshSessionPromise = null;
    }
  })();

  return refreshSessionPromise;
}

export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  const res = await refreshSessionSingleFlight();
  return res.accessToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { retryOn401?: boolean } = {},
): Promise<T> {
  const { apiBaseUrl } = resolveApiConfig();
  const { retryOn401 = true, headers: customHeaders, ...rest } = options;

  const buildHeaders = (token: string | null): Headers => {
    const headers = new Headers(customHeaders);
    if (!headers.has("Content-Type") && rest.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  };

  let response = await fetch(`${apiBaseUrl}${path}`, {
    ...rest,
    credentials: "include",
    headers: buildHeaders(inMemoryAccessToken),
  });

  if (
    response.status === 401 &&
    retryOn401 &&
    !path.startsWith("/api/auth/login") &&
    !path.startsWith("/api/auth/register") &&
    !path.startsWith("/api/auth/refresh")
  ) {
    const refreshed = await refreshAccessTokenSingleFlight();
    if (refreshed) {
      response = await fetch(`${apiBaseUrl}${path}`, {
        ...rest,
        credentials: "include",
        headers: buildHeaders(refreshed),
      });
    }
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
