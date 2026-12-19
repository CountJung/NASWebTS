import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

const logger = new Logger('Config');

export const DEFAULT_FRONTEND_URL = 'http://localhost:3000';

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function splitList(value: unknown): string[] {
  return typeof value === 'string'
    ? value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : [];
}

/**
 * Checks environment variables once at startup so a misconfigured server fails fast
 * with a clear message instead of failing on the first request.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];

  const jwtSecret = config.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.trim() === '') {
    errors.push('JWT_SECRET is required');
  } else if (jwtSecret.length < 32) {
    logger.warn(
      'JWT_SECRET is shorter than 32 characters; use a long random value in production',
    );
  }

  for (const key of [
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_CALLBACK_URL',
  ]) {
    const value = config[key];
    if (typeof value !== 'string' || value.trim() === '')
      errors.push(`${key} is required`);
  }
  if (
    typeof config.GOOGLE_CALLBACK_URL === 'string' &&
    config.GOOGLE_CALLBACK_URL &&
    !isHttpUrl(config.GOOGLE_CALLBACK_URL)
  ) {
    errors.push('GOOGLE_CALLBACK_URL must be an http(s) URL');
  }

  if (config.PORT !== undefined && config.PORT !== '') {
    const port = Number(config.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      errors.push('PORT must be a number between 1 and 65535');
  }

  for (const origin of [
    ...splitList(config.FRONTEND_URL),
    ...splitList(config.CORS_ORIGINS),
  ]) {
    if (!isHttpUrl(origin))
      errors.push(
        `"${origin}" in FRONTEND_URL/CORS_ORIGINS is not an http(s) URL`,
      );
  }

  if (
    config.MAX_UPLOAD_SIZE_MB !== undefined &&
    config.MAX_UPLOAD_SIZE_MB !== ''
  ) {
    const size = Number(config.MAX_UPLOAD_SIZE_MB);
    if (!Number.isFinite(size) || size < 0)
      errors.push(
        'MAX_UPLOAD_SIZE_MB must be 0 (no limit) or a positive number',
      );
  }

  if (splitList(config.ADMIN_EMAILS).length === 0) {
    logger.warn(
      'ADMIN_EMAILS is empty; nobody will be able to open Settings or Logs',
    );
  }

  if (errors.length > 0) {
    throw new Error(`Invalid configuration:\n- ${errors.join('\n- ')}`);
  }
  return config;
}

/** The main frontend URL, used for OAuth redirects. The first entry of FRONTEND_URL. */
export function getFrontendUrl(config: ConfigService): string {
  return (
    splitList(config.get<string>('FRONTEND_URL'))[0] ?? DEFAULT_FRONTEND_URL
  );
}

/** Every origin allowed to call the API: all FRONTEND_URL entries plus CORS_ORIGINS. */
export function getAllowedOrigins(config: ConfigService): string[] {
  const origins = [
    ...splitList(config.get<string>('FRONTEND_URL')),
    ...splitList(config.get<string>('CORS_ORIGINS')),
  ].map((origin) => new URL(origin).origin);
  return origins.length > 0 ? [...new Set(origins)] : [DEFAULT_FRONTEND_URL];
}

export function readUploadLimits(config: ConfigService): {
  maxFileSizeBytes: number;
} {
  const mb = Number(config.get<string>('MAX_UPLOAD_SIZE_MB') ?? 0);
  return {
    maxFileSizeBytes:
      Number.isFinite(mb) && mb > 0 ? Math.floor(mb * 1024 * 1024) : 0,
  };
}
