import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";

import { loadAppConfig } from "../config/env.config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { GoogleCallbackAuthGuard, GoogleStartAuthGuard } from "./guards/google-oauth.guard";
import { JwtAccessGuard } from "./guards/jwt-access.guard";
import { GoogleStrategy } from "./strategies/google.strategy";
import { JwtAccessStrategy } from "./strategies/jwt-access.strategy";

@Module({
  imports: [
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      useFactory: () => {
        const cfg = loadAppConfig();
        return {
          secret: cfg.jwtAccessSecret,
          signOptions: {
            expiresIn: cfg.jwtAccessExpiresIn as never,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAccessStrategy,
    GoogleStrategy,
    JwtAccessGuard,
    GoogleStartAuthGuard,
    GoogleCallbackAuthGuard,
  ],
  exports: [AuthService, JwtAccessGuard],
})
export class AuthModule {}
