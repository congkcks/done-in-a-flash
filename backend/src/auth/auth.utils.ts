import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;
const OAUTH_STATE_TTL_MS = 5 * 60 * 1000;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashTokenSha256(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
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

export function sanitizeAvatarUrl(raw: unknown): string | null {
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

export function signOAuthState(
  secret: string,
  nextPath: string,
  originHint?: string,
): { state: string; nonce: string } {
  const nonce = crypto.randomBytes(16).toString("hex");
  const payloadObj = {
    nonce,
    next: sanitizeInternalRedirectPath(nextPath, "/dashboard"),
    iat: Date.now(),
    ...(originHint ? { origin: originHint } : {}),
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return { state: `${payload}.${sig}`, nonce };
}

export function verifyOAuthState(
  secret: string,
  stateParam: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; nextPath: string; originHint?: string } {
  if (!stateParam || !cookieNonce) {
    return { valid: false, nextPath: "/dashboard" };
  }
  const parts = stateParam.split(".");
  if (parts.length !== 2) {
    return { valid: false, nextPath: "/dashboard" };
  }
  const [payload, sig] = parts;
  if (!payload || !sig) {
    return { valid: false, nextPath: "/dashboard" };
  }

  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, nextPath: "/dashboard" };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      nonce?: string;
      next?: string;
      iat?: number;
      origin?: string;
    };
    if (
      typeof parsed.nonce !== "string" ||
      typeof parsed.iat !== "number" ||
      Date.now() - parsed.iat > OAUTH_STATE_TTL_MS
    ) {
      return { valid: false, nextPath: "/dashboard" };
    }
    const n1 = Buffer.from(parsed.nonce, "utf8");
    const n2 = Buffer.from(cookieNonce, "utf8");
    if (n1.length !== n2.length || !crypto.timingSafeEqual(n1, n2)) {
      return { valid: false, nextPath: "/dashboard" };
    }
    return {
      valid: true,
      nextPath: sanitizeInternalRedirectPath(parsed.next, "/dashboard"),
      ...(typeof parsed.origin === "string" ? { originHint: parsed.origin } : {}),
    };
  } catch {
    return { valid: false, nextPath: "/dashboard" };
  }
}
