import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import { constants } from 'fs';
import * as path from 'path';

export interface HealthReport {
  status: 'ok' | 'error';
  checks: {
    storage: boolean;
    dataDir: boolean;
    logsDir: boolean;
    oauthConfigured: boolean;
  };
}

async function isWritableDir(dir: string): Promise<boolean> {
  try {
    const stats = await fs.stat(dir);
    if (!stats.isDirectory()) return false;
    await fs.access(dir, constants.R_OK | constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class HealthService {
  constructor(private readonly config: ConfigService) {}

  async check(): Promise<HealthReport> {
    const root = path.resolve(
      this.config.get<string>('ROOT_PATH') || './nas-storage',
    );
    const checks = {
      storage: await isWritableDir(root),
      // users.json lives here; it is created on first start.
      dataDir: await isWritableDir(path.join(process.cwd(), 'data')),
      logsDir: await isWritableDir(path.join(process.cwd(), 'logs')),
      oauthConfigured: [
        'GOOGLE_CLIENT_ID',
        'GOOGLE_CLIENT_SECRET',
        'GOOGLE_CALLBACK_URL',
      ].every((key) => Boolean(this.config.get<string>(key))),
    };
    const ok = Object.values(checks).every(Boolean);
    return { status: ok ? 'ok' : 'error', checks };
  }
}
