import crypto from "node:crypto";

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isProduction: boolean;
  databaseUrl: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  refreshTokenTtlDays: number;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
  appUrl: string;
  corsOrigins: string[];
  cookieDomain: string | undefined;
}

const EPHEMERAL_DEV_ACCESS_SECRET = crypto.randomBytes(32).toString("hex");
const EPHEMERAL_DEV_REFRESH_SECRET = crypto.randomBytes(32).toString("hex");

export function loadAppConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV?.trim() || "development";
  const isProduction = nodeEnv === "production";
  const port = Number.parseInt(process.env.BACKEND_PORT || process.env.PORT || "4000", 10) || 4000;

  const databaseUrl = process.env.DATABASE_URL?.trim() || "";
  const jwtAccessSecret =
    process.env.JWT_ACCESS_SECRET?.trim() ||
    (isProduction ? "" : EPHEMERAL_DEV_ACCESS_SECRET);
  const jwtRefreshSecret =
    process.env.JWT_REFRESH_SECRET?.trim() ||
    (isProduction ? "" : EPHEMERAL_DEV_REFRESH_SECRET);

  if (isProduction && (!jwtAccessSecret || !jwtRefreshSecret)) {
    throw new Error(
      "Missing JWT_ACCESS_SECRET or JWT_REFRESH_SECRET in production environment.",
    );
  }

  const appUrl = (
    process.env.APP_URL?.trim() ||
    process.env.VITE_APP_URL?.trim() ||
    (isProduction ? "https://vocabup.io.vn" : "http://localhost:8080")
  ).replace(/\/+$/, "");

  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  const googleCallbackUrl =
    process.env.GOOGLE_CALLBACK_URL?.trim() || `${appUrl}/auth/google/callback`;

  const rawCors = process.env.CORS_ORIGIN?.trim() || "";
  const corsOrigins = rawCors
    ? rawCors
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean)
    : Array.from(
        new Set([
          appUrl,
          "https://vocabup.io.vn",
          "https://www.vocabup.io.vn",
          "http://localhost:8080",
          "http://127.0.0.1:8080",
        ]),
      );

  const refreshDaysRaw = Number.parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || "30", 10);

  return {
    port,
    nodeEnv,
    isProduction,
    databaseUrl,
    jwtAccessSecret,
    jwtRefreshSecret,
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN?.trim() || "15m",
    refreshTokenTtlDays: Number.isFinite(refreshDaysRaw) && refreshDaysRaw > 0 ? refreshDaysRaw : 30,
    googleClientId,
    googleClientSecret,
    googleCallbackUrl,
    appUrl,
    corsOrigins,
    cookieDomain: process.env.COOKIE_DOMAIN?.trim() || undefined,
  };
}
