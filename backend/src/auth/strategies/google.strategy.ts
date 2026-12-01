import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy, type Profile } from "passport-google-oauth20";

import { loadAppConfig } from "../../config/env.config";
import type { GoogleValidatedProfile } from "../auth.types";
import { sanitizeAvatarUrl } from "../auth.utils";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor() {
    const cfg = loadAppConfig();
    super({
      clientID: cfg.googleClientId || "UNCONFIGURED_GOOGLE_CLIENT_ID",
      clientSecret: cfg.googleClientSecret || "UNCONFIGURED_GOOGLE_CLIENT_SECRET",
      callbackURL: cfg.googleCallbackUrl,
      scope: ["email", "profile"],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): GoogleValidatedProfile {
    const primaryEmail = profile.emails?.[0];
    const email = primaryEmail?.value?.trim().toLowerCase() ?? "";
    const rawJson = (profile._json ?? {}) as Record<string, unknown>;
    const emailVerified =
      primaryEmail?.verified === true ||
      rawJson["email_verified"] === true ||
      rawJson["verified_email"] === true;

    if (!profile.id || !email) {
      throw new UnauthorizedException("Google không cung cấp đầy đủ thông tin tài khoản.");
    }

    const displayName =
      profile.displayName?.trim() ||
      (typeof rawJson["name"] === "string" ? rawJson["name"].trim() : "") ||
      email.split("@")[0] ||
      "Học viên VocabUp";

    const avatarUrl = sanitizeAvatarUrl(
      profile.photos?.[0]?.value ?? rawJson["picture"],
    );

    return {
      provider: "google",
      providerAccountId: profile.id,
      email,
      emailVerified,
      displayName,
      avatarUrl,
    };
  }
}
