import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { getAllowedOrigins } from './config/app-config';
import { requestIdMiddleware } from './common/request-id';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const configService = app.get(ConfigService);

  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));

  app.use(requestIdMiddleware);

  // JSON bodies are small (paths, names, settings); uploads use multipart and have their own limits.
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: false, limit: '100kb' }));

  if (configService.get<string>('TRUST_PROXY') === 'true') {
    // Behind a reverse proxy (nginx, Caddy, Cloudflare), use the client IP for rate limiting and audit logs.
    app.set('trust proxy', 1);
  }

  app.setGlobalPrefix('api');

  // Validate and strip request bodies/queries against the DTOs at every controller boundary.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidUnknownValues: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: getAllowedOrigins(configService),
    credentials: true,
    // Lets the browser read the file name of downloads.
    exposedHeaders: ['Content-Disposition', 'X-Request-Id'],
  });

  const port = Number(configService.get<string>('PORT')) || 4000;
  await app.listen(port);
}
void bootstrap();
