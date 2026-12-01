import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { describe, expect, it, vi } from "vitest";

import { AuthService } from "../src/auth/auth.service";
import {
  hashPassword,
  hashTokenSha256,
  sanitizeInternalRedirectPath,
  signOAuthState,
  verifyOAuthState,
  verifyPassword,
} from "../src/auth/auth.utils";
import type { PrismaService } from "../src/prisma/prisma.service";

describe("VocabUp NestJS Auth & Security", () => {
  it("hashes passwords with bcrypt and verifies correctly", async () => {
    const hash = await hashPassword("SecretPass123!");
    expect(hash.startsWith("$2")).toBe(true);
    expect(hash).not.toContain("SecretPass123!");
    expect(await verifyPassword("SecretPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs and verifies OAuth state with CSRF nonce and blocks tampering", () => {
    const secret = "test-jwt-access-secret-32-chars-minimum";
    const { state, nonce } = signOAuthState(secret, "/vocabulary", "https://vocabup.io.vn");

    const ok = verifyOAuthState(secret, state, nonce);
    expect(ok.valid).toBe(true);
    expect(ok.nextPath).toBe("/vocabulary");
    expect(ok.originHint).toBe("https://vocabup.io.vn");

    expect(verifyOAuthState(secret, state, "wrong-nonce").valid).toBe(false);
    expect(verifyOAuthState(secret, `${state}tamper`, nonce).valid).toBe(false);
    expect(verifyOAuthState("different-secret", state, nonce).valid).toBe(false);
  });

  it("sanitizes internal redirect targets and rejects external URLs", () => {
    expect(sanitizeInternalRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/vocabulary?level=A1")).toBe("/vocabulary?level=A1");
    expect(sanitizeInternalRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("\\evil")).toBe("/dashboard");
  });

  it("rejects unverified Google email and prevents pre-hijacking unverified email accounts", async () => {
    const jwt = new JwtService({ secret: "test-access-secret", signOptions: { expiresIn: "15m" } });
    const fakePrisma = {
      isConfigured: () => true,
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          oAuthAccount: {
            findUnique: vi.fn().mockResolvedValue(null),
          },
          user: {
            findUnique: vi.fn().mockResolvedValue({
              id: "u-existing",
              email: "victim@example.com",
              emailVerified: false,
              passwordHash: "hash",
              profile: null,
              oauthAccounts: [],
            }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(fakePrisma, jwt);

    await expect(
      service.handleGoogleOAuthLogin(
        {
          provider: "google",
          providerAccountId: "g-sub-1",
          email: "victim@example.com",
          emailVerified: false,
          displayName: "Attacker",
          avatarUrl: null,
        },
        {},
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.handleGoogleOAuthLogin(
        {
          provider: "google",
          providerAccountId: "g-sub-1",
          email: "victim@example.com",
          emailVerified: true,
          displayName: "Attacker",
          avatarUrl: null,
        },
        {},
      ),
    ).rejects.toThrow("email_exists_unverified");
  });

  it("revokes entire token family on refresh token reuse detection", async () => {
    const jwt = new JwtService({ secret: "test-access-secret", signOptions: { expiresIn: "15m" } });
    const updateMany = vi.fn().mockResolvedValue({ count: 2 });
    const rawToken = "reused-refresh-token-value";

    const fakePrisma = {
      isConfigured: () => true,
      refreshSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "sess-1",
          userId: "u-1",
          familyId: "fam-999",
          tokenHash: hashTokenSha256(rawToken),
          revokedAt: new Date("2026-12-01T00:00:00Z"),
          expiresAt: new Date(Date.now() + 86400_000),
          user: {
            id: "u-1",
            email: "a@b.com",
            emailVerified: true,
            passwordHash: null,
            role: "learner",
            profile: null,
            oauthAccounts: [],
          },
        }),
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new AuthService(fakePrisma, jwt);

    await expect(service.refreshSession(rawToken, {})).rejects.toThrow(UnauthorizedException);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ familyId: "fam-999", revokedAt: null }),
      }),
    );
  });
});
