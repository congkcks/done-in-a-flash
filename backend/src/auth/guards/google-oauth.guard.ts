import { ExecutionContext, Injectable } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import type { Request, Response } from "express";

import { loadAppConfig } from "../../config/env.config";
import {
  sanitizeInternalRedirectPath,
  signOAuthState,
  verifyOAuthState,
} from "../auth.utils";

export const OAUTH_STATE_COOKIE = "vocabup_oauth_state";

export interface RequestWithOAuthState extends Request {
  oauthError?: string;
  oauthNextPath?: string;
  oauthOrigin?: string;
}

@Injectable()
export class GoogleStartAuthGuard extends AuthGuard("google") {
  private readonly cfg = loadAppConfig();

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    if (!this.cfg.googleClientId || !this.cfg.googleClientSecret) {
      res.redirect(`${this.cfg.appUrl}/auth/callback?error=google_not_configured`);
      return false;
    }

    const host = req.get("x-forwarded-host") || req.get("host") || "";
    const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0]?.trim();
    const requestOrigin =
      host && this.cfg.corsOrigins.includes(`${proto}://${host}`)
        ? `${proto}://${host}`
        : undefined;

    if (!req.query["next"] && requestOrigin) {
      // Keep originHint available in state
    }

    return (await super.canActivate(context)) as boolean;
  }

  override getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const nextParam = typeof req.query["next"] === "string" ? req.query["next"] : "/dashboard";
    const safeNext = sanitizeInternalRedirectPath(nextParam, "/dashboard");

    const host = req.get("x-forwarded-host") || req.get("host") || "";
    const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0]?.trim();
    const requestOrigin =
      host && this.cfg.corsOrigins.includes(`${proto}://${host}`)
        ? `${proto}://${host}`
        : undefined;

    const { state, nonce } = signOAuthState(this.cfg.jwtAccessSecret, safeNext, requestOrigin);

    res.cookie(OAUTH_STATE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cfg.isProduction,
      path: "/",
      maxAge: 5 * 60 * 1000,
    });

    return {
      scope: ["email", "profile"],
      state,
      prompt: "select_account",
      accessType: "online",
      session: false,
    };
  }
}

@Injectable()
export class GoogleCallbackAuthGuard extends AuthGuard("google") {
  private readonly cfg = loadAppConfig();

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithOAuthState>();
    const res = context.switchToHttp().getResponse<Response>();

    const stateParam = typeof req.query["state"] === "string" ? req.query["state"] : undefined;
    const cookieNonce =
      typeof req.cookies?.[OAUTH_STATE_COOKIE] === "string"
        ? (req.cookies[OAUTH_STATE_COOKIE] as string)
        : undefined;

    res.clearCookie(OAUTH_STATE_COOKIE, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cfg.isProduction,
      path: "/",
    });

    const verified = verifyOAuthState(this.cfg.jwtAccessSecret, stateParam, cookieNonce);
    const targetOrigin = verified.originHint || this.cfg.appUrl;
    req.oauthNextPath = verified.nextPath;
    req.oauthOrigin = targetOrigin;

    if (!this.cfg.googleClientId || !this.cfg.googleClientSecret) {
      res.redirect(`${targetOrigin}/auth/callback?error=google_not_configured`);
      return false;
    }

    if (!verified.valid) {
      res.redirect(`${targetOrigin}/auth/callback?error=invalid_oauth_state`);
      return false;
    }

    const oauthErr = typeof req.query["error"] === "string" ? req.query["error"] : undefined;
    if (oauthErr) {
      res.redirect(`${targetOrigin}/auth/callback?error=${encodeURIComponent(oauthErr)}`);
      return false;
    }

    return (await super.canActivate(context)) as boolean;
  }

  override getAuthenticateOptions() {
    return {
      session: false,
    };
  }

  override handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
    _info: unknown,
    context: ExecutionContext,
  ): TUser {
    const req = context.switchToHttp().getRequest<RequestWithOAuthState>();
    if (err || !user) {
      req.oauthError =
        err instanceof Error ? err.message : "google_oauth_failed";
      return null as unknown as TUser;
    }
    return user;
  }
}
