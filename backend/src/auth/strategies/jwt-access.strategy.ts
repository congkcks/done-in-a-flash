import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";

import { loadAppConfig } from "../../config/env.config";
import type { AuthenticatedUser, JwtAccessPayload } from "../auth.types";

@Injectable()
export class JwtAccessStrategy extends PassportStrategy(Strategy, "jwt-access") {
  constructor() {
    const cfg = loadAppConfig();
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: cfg.jwtAccessSecret,
    });
  }

  validate(payload: JwtAccessPayload): AuthenticatedUser {
    if (!payload?.sub || payload.type !== "access") {
      throw new UnauthorizedException("Token truy cập không hợp lệ.");
    }
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role || "learner",
    };
  }
}
