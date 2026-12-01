import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { loadAppConfig } from "../config/env.config";
import { AuthService, type SessionClientMeta } from "./auth.service";
import type { AuthenticatedUser, GoogleValidatedProfile } from "./auth.types";
import { CurrentUser } from "./decorators/current-user.decorator";
import {
  ChangePasswordDto,
  ConfirmPasswordResetDto,
  LoginDto,
  RegisterDto,
  RequestPasswordResetDto,
} from "./dto/auth.dto";
import {
  GoogleCallbackAuthGuard,
  GoogleStartAuthGuard,
  type RequestWithOAuthState,
} from "./guards/google-oauth.guard";
import { JwtAccessGuard } from "./guards/jwt-access.guard";

export const REFRESH_COOKIE_NAME = "vocabup_refresh";

@Controller()
export class AuthController {
  private readonly cfg = loadAppConfig();

  constructor(private readonly authService: AuthService) {}

  private extractMeta(req: Request): SessionClientMeta {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      typeof forwarded === "string"
        ? forwarded.split(",")[0]?.trim()
        : Array.isArray(forwarded)
          ? forwarded[0]
          : req.ip;
    return {
      userAgent: req.get("user-agent"),
      ipAddress: ip,
    };
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cfg.isProduction,
      path: "/api/auth",
      maxAge: this.cfg.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
      ...(this.cfg.cookieDomain ? { domain: this.cfg.cookieDomain } : {}),
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cfg.isProduction,
      path: "/api/auth",
      ...(this.cfg.cookieDomain ? { domain: this.cfg.cookieDomain } : {}),
    });
  }

  @Post("api/auth/register")
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerWithEmail(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Post("api/auth/login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithEmail(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Post("api/auth/refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh =
      typeof req.cookies?.[REFRESH_COOKIE_NAME] === "string"
        ? (req.cookies[REFRESH_COOKIE_NAME] as string)
        : undefined;
    try {
      const result = await this.authService.refreshSession(rawRefresh, this.extractMeta(req));
      this.setRefreshCookie(res, result.refreshToken);
      return {
        accessToken: result.accessToken,
        user: result.user,
      };
    } catch (err) {
      this.clearRefreshCookie(res);
      throw err;
    }
  }

  @Post("api/auth/logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh =
      typeof req.cookies?.[REFRESH_COOKIE_NAME] === "string"
        ? (req.cookies[REFRESH_COOKIE_NAME] as string)
        : undefined;
    await this.authService.logout(rawRefresh);
    this.clearRefreshCookie(res);
    return { ok: true };
  }

  @Get("api/auth/me")
  @UseGuards(JwtAccessGuard)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { user: await this.authService.getMe(user.userId) };
  }

  @Post("api/auth/change-password")
  @UseGuards(JwtAccessGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.authService.changePassword(user.userId, dto);
    return { ok: true };
  }

  @Post("api/auth/password-reset/request")
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post("api/auth/password-reset/confirm")
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    return this.authService.confirmPasswordReset(dto);
  }

  @Delete("api/auth/account")
  @UseGuards(JwtAccessGuard)
  async deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.deleteAccount(user.userId);
    this.clearRefreshCookie(res);
    return { deleted: true };
  }

  @Get("auth/google")
  @UseGuards(GoogleStartAuthGuard)
  googleAuthStart() {
    // Handled by Passport GoogleStartAuthGuard redirect
  }

  @Get("auth/google/callback")
  @UseGuards(GoogleCallbackAuthGuard)
  async googleAuthCallback(
    @Req() req: RequestWithOAuthState & { user?: GoogleValidatedProfile },
    @Res() res: Response,
  ) {
    const targetOrigin = req.oauthOrigin || this.cfg.appUrl;
    const nextPath = req.oauthNextPath || "/dashboard";

    if (req.oauthError || !req.user) {
      const code = encodeURIComponent(req.oauthError || "google_oauth_failed");
      return res.redirect(`${targetOrigin}/auth/callback?error=${code}`);
    }

    try {
      const session = await this.authService.handleGoogleOAuthLogin(
        req.user,
        this.extractMeta(req),
      );
      this.setRefreshCookie(res, session.refreshToken);
      return res.redirect(
        `${targetOrigin}/auth/callback?oauth=success&next=${encodeURIComponent(nextPath)}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "google_oauth_failed";
      return res.redirect(
        `${targetOrigin}/auth/callback?error=${encodeURIComponent(message)}`,
      );
    }
  }
}
