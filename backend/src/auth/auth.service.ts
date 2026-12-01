import crypto from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Prisma } from "@prisma/client";

import { loadAppConfig } from "../config/env.config";
import { PrismaService } from "../prisma/prisma.service";
import type {
  GoogleValidatedProfile,
  JwtAccessPayload,
  PublicAuthUser,
} from "./auth.types";
import {
  generateOpaqueToken,
  hashPassword,
  hashTokenSha256,
  verifyPassword,
} from "./auth.utils";
import type {
  ChangePasswordDto,
  ConfirmPasswordResetDto,
  LoginDto,
  RegisterDto,
} from "./dto/auth.dto";

export interface SessionClientMeta {
  userAgent?: string | undefined;
  ipAddress?: string | undefined;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  user: PublicAuthUser;
}

@Injectable()
export class AuthService {
  private readonly cfg = loadAppConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  isGoogleConfigured(): boolean {
    return Boolean(this.cfg.googleClientId && this.cfg.googleClientSecret);
  }

  private assertDatabaseConfigured(): void {
    if (!this.prisma.isConfigured()) {
      throw new ServiceUnavailableException(
        "Cơ sở dữ liệu PostgreSQL (DATABASE_URL) chưa được cấu hình.",
      );
    }
  }

  private signAccessToken(user: { id: string; email: string; role: string }): string {
    const payload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      role: user.role || "learner",
      type: "access",
    };
    return this.jwt.sign(payload);
  }

  private async createRefreshSession(
    tx: Prisma.TransactionClient,
    userId: string,
    meta: SessionClientMeta,
    familyId?: string,
  ): Promise<string> {
    const rawRefreshToken = generateOpaqueToken(48);
    const tokenHash = hashTokenSha256(rawRefreshToken);
    const expiresAt = new Date(
      Date.now() + this.cfg.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    await tx.refreshSession.create({
      data: {
        userId,
        familyId: familyId ?? crypto.randomUUID(),
        tokenHash,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        expiresAt,
      },
    });

    return rawRefreshToken;
  }

  private toPublicUser(record: {
    id: string;
    email: string;
    emailVerified: boolean;
    passwordHash: string | null;
    profile: { displayName: string; avatarUrl: string | null } | null;
    oauthAccounts: Array<{ provider: string }>;
  }): PublicAuthUser {
    const providers = new Set<string>();
    if (record.passwordHash) providers.add("email");
    for (const acc of record.oauthAccounts) {
      providers.add(acc.provider);
    }

    return {
      id: record.id,
      email: record.email,
      displayName:
        record.profile?.displayName || record.email.split("@")[0] || "Học viên VocabUp",
      avatarUrl: record.profile?.avatarUrl ?? null,
      emailVerified: record.emailVerified,
      providers: Array.from(providers),
      hasPassword: Boolean(record.passwordHash),
    };
  }

  async registerWithEmail(
    dto: RegisterDto,
    meta: SessionClientMeta,
  ): Promise<AuthSessionResult> {
    this.assertDatabaseConfigured();
    const email = dto.email.trim().toLowerCase();
    const displayName = dto.displayName.trim() || email.split("@")[0] || "Học viên VocabUp";
    const englishLevel = dto.preferredLevel ?? "A1";
    const targetLevel = englishLevel === "B1" ? "TOEIC" : "B1";

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(
        "Email này đã được đăng ký. Hãy đăng nhập hoặc khôi phục mật khẩu.",
      );
    }

    const passwordHash = await hashPassword(dto.password);

    const { user, refreshToken } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          emailVerified: false,
          passwordHash,
          role: "learner",
          profile: {
            create: {
              displayName,
              englishLevel,
              targetLevel,
              learningPurpose: "general",
              onboardingCompleted: false,
            },
          },
          preferences: {
            create: {},
          },
          notebookCollections: {
            createMany: {
              data: [
                {
                  id: `${crypto.randomUUID()}:col-important`,
                  name: "Từ vựng trọng tâm",
                  description: "Các từ cần ghi nhớ ưu tiên",
                },
                {
                  id: `${crypto.randomUUID()}:col-toeic`,
                  name: "Ôn thi TOEIC",
                  description: "Từ vựng công sở & thương mại",
                },
              ],
            },
          },
        },
        include: {
          profile: true,
          oauthAccounts: { select: { provider: true } },
        },
      });

      const rawRefresh = await this.createRefreshSession(tx, created.id, meta);
      return { user: created, refreshToken: rawRefresh };
    });

    const accessToken = this.signAccessToken(user);
    return {
      accessToken,
      refreshToken,
      user: this.toPublicUser(user),
    };
  }

  async loginWithEmail(dto: LoginDto, meta: SessionClientMeta): Promise<AuthSessionResult> {
    this.assertDatabaseConfigured();
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        profile: true,
        oauthAccounts: { select: { provider: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException("Email hoặc mật khẩu không chính xác.");
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException(
        "Tài khoản này được tạo qua Google. Vui lòng bấm \"Tiếp tục với Google\" để đăng nhập.",
      );
    }

    const matches = await verifyPassword(dto.password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException("Email hoặc mật khẩu không chính xác.");
    }

    const refreshToken = await this.prisma.$transaction((tx) =>
      this.createRefreshSession(tx, user.id, meta),
    );
    const accessToken = this.signAccessToken(user);

    return {
      accessToken,
      refreshToken,
      user: this.toPublicUser(user),
    };
  }

  /**
   * Handles Google OAuth login/signup idempotently with anti-account-takeover checks:
   * - Requires Google `email_verified === true`.
   * - Existing (google, sub) links directly without overwriting customized profile fields.
   * - Existing email without Google link is only auto-linked when `existingUser.emailVerified === true`.
   */
  async handleGoogleOAuthLogin(
    profile: GoogleValidatedProfile,
    meta: SessionClientMeta,
  ): Promise<AuthSessionResult> {
    this.assertDatabaseConfigured();
    if (!profile.email || !profile.emailVerified) {
      throw new ForbiddenException("provider_email_needs_verification");
    }

    const { user, refreshToken } = await this.prisma.$transaction(async (tx) => {
      const existingOAuth = await tx.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId: profile.providerAccountId,
          },
        },
        include: {
          user: {
            include: {
              profile: true,
              oauthAccounts: { select: { provider: true } },
            },
          },
        },
      });

      if (existingOAuth) {
        const existingUser = existingOAuth.user;
        await this.ensureProfileEnrichedOnce(tx, existingUser.id, existingUser.email, existingUser.profile, profile);
        const refreshedUser = await tx.user.findUniqueOrThrow({
          where: { id: existingUser.id },
          include: { profile: true, oauthAccounts: { select: { provider: true } } },
        });
        const rawRefresh = await this.createRefreshSession(tx, refreshedUser.id, meta);
        return { user: refreshedUser, refreshToken: rawRefresh };
      }

      const existingByEmail = await tx.user.findUnique({
        where: { email: profile.email },
        include: {
          profile: true,
          oauthAccounts: { select: { provider: true } },
        },
      });

      if (existingByEmail) {
        if (!existingByEmail.emailVerified) {
          throw new ForbiddenException("email_exists_unverified");
        }

        await tx.oAuthAccount.create({
          data: {
            userId: existingByEmail.id,
            provider: "google",
            providerAccountId: profile.providerAccountId,
            email: profile.email,
            emailVerified: true,
          },
        });

        await this.ensureProfileEnrichedOnce(
          tx,
          existingByEmail.id,
          existingByEmail.email,
          existingByEmail.profile,
          profile,
        );

        const refreshedUser = await tx.user.findUniqueOrThrow({
          where: { id: existingByEmail.id },
          include: { profile: true, oauthAccounts: { select: { provider: true } } },
        });
        const rawRefresh = await this.createRefreshSession(tx, refreshedUser.id, meta);
        return { user: refreshedUser, refreshToken: rawRefresh };
      }

      const createdUser = await tx.user.create({
        data: {
          email: profile.email,
          emailVerified: true,
          passwordHash: null,
          role: "learner",
          oauthAccounts: {
            create: {
              provider: "google",
              providerAccountId: profile.providerAccountId,
              email: profile.email,
              emailVerified: true,
            },
          },
          profile: {
            create: {
              displayName: profile.displayName,
              avatarUrl: profile.avatarUrl,
              englishLevel: "A1",
              targetLevel: "B1",
              learningPurpose: "general",
              onboardingCompleted: false,
            },
          },
          preferences: {
            create: {},
          },
          notebookCollections: {
            createMany: {
              data: [
                {
                  id: `${crypto.randomUUID()}:col-important`,
                  name: "Từ vựng trọng tâm",
                  description: "Các từ cần ghi nhớ ưu tiên",
                },
                {
                  id: `${crypto.randomUUID()}:col-toeic`,
                  name: "Ôn thi TOEIC",
                  description: "Từ vựng công sở & thương mại",
                },
              ],
            },
          },
        },
        include: {
          profile: true,
          oauthAccounts: { select: { provider: true } },
        },
      });

      const rawRefresh = await this.createRefreshSession(tx, createdUser.id, meta);
      return { user: createdUser, refreshToken: rawRefresh };
    });

    return {
      accessToken: this.signAccessToken(user),
      refreshToken,
      user: this.toPublicUser(user),
    };
  }

  private async ensureProfileEnrichedOnce(
    tx: Prisma.TransactionClient,
    userId: string,
    email: string,
    existingProfile: {
      displayName: string;
      avatarUrl: string | null;
      onboardingCompleted: boolean;
    } | null,
    googleProfile: GoogleValidatedProfile,
  ): Promise<void> {
    if (!existingProfile) {
      await tx.profile.upsert({
        where: { id: userId },
        create: {
          id: userId,
          displayName: googleProfile.displayName,
          avatarUrl: googleProfile.avatarUrl,
          englishLevel: "A1",
          targetLevel: "B1",
          learningPurpose: "general",
          onboardingCompleted: false,
        },
        update: {},
      });
      await tx.userPreference.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      return;
    }

    const emailPrefix = email.split("@")[0]?.trim() ?? "";
    const isDefaultName =
      !existingProfile.displayName.trim() ||
      existingProfile.displayName === "Học viên VocabUp" ||
      (Boolean(emailPrefix) && existingProfile.displayName === emailPrefix);

    const patch: { displayName?: string; avatarUrl?: string | null } = {};
    if (!existingProfile.onboardingCompleted && isDefaultName && googleProfile.displayName) {
      patch.displayName = googleProfile.displayName;
    }
    if (existingProfile.avatarUrl === null && googleProfile.avatarUrl) {
      patch.avatarUrl = googleProfile.avatarUrl;
    }

    if (Object.keys(patch).length > 0) {
      await tx.profile.update({
        where: { id: userId },
        data: patch,
      });
    }
  }

  async refreshSession(
    rawRefreshToken: string | undefined,
    meta: SessionClientMeta,
  ): Promise<AuthSessionResult> {
    this.assertDatabaseConfigured();
    if (!rawRefreshToken) {
      throw new UnauthorizedException("Không tìm thấy phiên đăng nhập.");
    }

    const tokenHash = hashTokenSha256(rawRefreshToken);
    const existing = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            profile: true,
            oauthAccounts: { select: { provider: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException("Phiên đăng nhập không hợp lệ.");
    }

    // Reuse detection: if an already-rotated token is presented again, revoke the whole token family.
    if (existing.revokedAt !== null) {
      await this.prisma.refreshSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("Phiên đăng nhập đã bị thu hồi vì lý do bảo mật.");
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }

    const newRefreshToken = await this.prisma.$transaction(async (tx) => {
      await tx.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      return this.createRefreshSession(tx, existing.userId, meta, existing.familyId);
    });

    return {
      accessToken: this.signAccessToken(existing.user),
      refreshToken: newRefreshToken,
      user: this.toPublicUser(existing.user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken || !this.prisma.isConfigured()) return;
    const tokenHash = hashTokenSha256(rawRefreshToken);
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string): Promise<PublicAuthUser> {
    this.assertDatabaseConfigured();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        oauthAccounts: { select: { provider: true } },
      },
    });
    if (!user) {
      throw new UnauthorizedException("Tài khoản không tồn tại.");
    }
    return this.toPublicUser(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    this.assertDatabaseConfigured();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException("Tài khoản không tồn tại.");
    }
    if (user.passwordHash) {
      if (!dto.currentPassword) {
        throw new BadRequestException("Vui lòng nhập mật khẩu hiện tại.");
      }
      const valid = await verifyPassword(dto.currentPassword, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException("Mật khẩu hiện tại không chính xác.");
      }
    }

    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }

  async requestPasswordReset(emailRaw: string): Promise<{ ok: true }> {
    this.assertDatabaseConfigured();
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashTokenSha256(rawToken);
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
    }
    return { ok: true };
  }

  async confirmPasswordReset(dto: ConfirmPasswordResetDto): Promise<{ ok: true }> {
    this.assertDatabaseConfigured();
    const tokenHash = hashTokenSha256(dto.token);
    const resetRow = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!resetRow || resetRow.usedAt || resetRow.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
    }

    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.update({
        where: { id: resetRow.id },
        data: { usedAt: new Date() },
      });
      await tx.user.update({
        where: { id: resetRow.userId },
        data: { passwordHash },
      });
      await tx.refreshSession.updateMany({
        where: { userId: resetRow.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { ok: true };
  }

  async deleteAccount(userId: string): Promise<void> {
    this.assertDatabaseConfigured();
    await this.prisma.user.delete({
      where: { id: userId },
    });
  }
}
