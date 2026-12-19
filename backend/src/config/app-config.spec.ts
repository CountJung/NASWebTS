import type { ConfigService } from '@nestjs/config';
import {
  getAllowedOrigins,
  getFrontendUrl,
  readUploadLimits,
  validateEnv,
} from './app-config';

const valid = {
  JWT_SECRET: 'x'.repeat(40),
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  GOOGLE_CALLBACK_URL: 'https://nas.example.com/api/auth/google/callback',
  ADMIN_EMAILS: 'admin@example.com',
};

const configOf = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('app config', () => {
  it('accepts a complete configuration', () => {
    expect(
      validateEnv({
        ...valid,
        PORT: '4000',
        FRONTEND_URL: 'https://nas.example.com',
      }),
    ).toBeTruthy();
  });

  it('lists every problem at once', () => {
    expect(() =>
      validateEnv({
        ...valid,
        JWT_SECRET: '',
        PORT: '99999',
        FRONTEND_URL: 'nas.example.com',
        MAX_UPLOAD_SIZE_MB: '-1',
      }),
    ).toThrow(
      /JWT_SECRET[\s\S]*PORT[\s\S]*nas\.example\.com[\s\S]*MAX_UPLOAD_SIZE_MB/,
    );
  });

  it('requires the Google OAuth settings', () => {
    expect(() => validateEnv({ JWT_SECRET: valid.JWT_SECRET })).toThrow(
      /GOOGLE_CLIENT_ID/,
    );
  });

  it('allows every configured origin for CORS and uses the first for redirects', () => {
    const config = configOf({
      FRONTEND_URL: 'https://nas.example.com, http://localhost:3000',
      CORS_ORIGINS: 'https://nas.example.com/,https://other.example.com',
    });
    expect(getAllowedOrigins(config)).toEqual([
      'https://nas.example.com',
      'http://localhost:3000',
      'https://other.example.com',
    ]);
    expect(getFrontendUrl(config)).toBe('https://nas.example.com');
  });

  it('defaults to localhost and no upload size limit', () => {
    expect(getAllowedOrigins(configOf({}))).toEqual(['http://localhost:3000']);
    expect(readUploadLimits(configOf({})).maxFileSizeBytes).toBe(0);
    expect(
      readUploadLimits(configOf({ MAX_UPLOAD_SIZE_MB: '10' })).maxFileSizeBytes,
    ).toBe(10 * 1024 * 1024);
  });
});
