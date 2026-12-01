import { Controller, Get } from "@nestjs/common";

import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";

@Controller("api/health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  @Get()
  async check() {
    const db = await this.prisma.checkHealth();
    return {
      ok: db.connected,
      databaseConfigured: db.configured,
      databaseConnected: db.connected,
      googleOAuthConfigured: this.authService.isGoogleConfigured(),
      ...(db.error ? { error: db.error } : {}),
    };
  }
}
