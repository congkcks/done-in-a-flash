import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private connected = false;

  isConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL?.trim());
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn("DATABASE_URL is not configured; PostgreSQL persistence is inactive.");
      return;
    }
    try {
      await this.$connect();
      this.connected = true;
      this.logger.log("Connected to PostgreSQL via Prisma.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown database connection error";
      this.logger.error(`Failed initial PostgreSQL connection: ${msg}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) {
      await this.$disconnect();
    }
  }

  async checkHealth(): Promise<{ configured: boolean; connected: boolean; error?: string }> {
    if (!this.isConfigured()) {
      return { configured: false, connected: false, error: "DATABASE_URL is not set." };
    }
    try {
      await this.$queryRaw`SELECT 1`;
      this.connected = true;
      return { configured: true, connected: true };
    } catch (err) {
      this.connected = false;
      return {
        configured: true,
        connected: false,
        error: err instanceof Error ? err.message : "Database query failed",
      };
    }
  }
}
