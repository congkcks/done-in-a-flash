import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import { AppModule } from "./app.module";
import { loadAppConfig } from "./config/env.config";

async function bootstrap() {
  const cfg = loadAppConfig();
  const app = await NestFactory.create(AppModule);

  const expressInstance = app.getHttpAdapter().getInstance() as {
    set?: (key: string, val: unknown) => void;
  };
  expressInstance.set?.("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cookieParser());

  app.enableCors({
    origin: cfg.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  await app.listen(cfg.port, "0.0.0.0");
  // Log port only, never log secrets or credentials
  console.log(`[vocabup-backend] NestJS API listening on http://0.0.0.0:${cfg.port}`);
}

void bootstrap();
