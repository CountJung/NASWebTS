import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as fsp from 'fs/promises';
import { isInside, resolveInside } from '../common/safe-path';
import { writeFileAtomicSync } from '../common/atomic-write';

@Injectable()
export class SystemService {
  private readonly backendEnvPath = path.join(process.cwd(), '.env');
  private readonly frontendEnvPath = path.join(
    process.cwd(),
    '../frontend/.env.local',
  );
  private readonly logsRootPath = path.join(process.cwd(), 'logs');

  private parseEnv(content: string): Record<string, string> {
    const config: Record<string, string> = {};
    const lines = content.split('\n');
    for (const line of lines) {
      const match = line.match(/^([^=]+)=(.*)$/);
      if (match) {
        config[match[1].trim()] = match[2].trim();
      }
    }
    return config;
  }

  private updateEnvVariable(
    content: string,
    key: string,
    value: string,
  ): string {
    const regex = new RegExp(`^${key}=.*`, 'm');
    if (regex.test(content)) {
      return content.replace(regex, `${key}=${value}`);
    } else {
      const prefix = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
      return `${content}${prefix}${key}=${value}\n`;
    }
  }

  async getConfig() {
    let backendConfig: Record<string, string> = {};
    let frontendConfig: Record<string, string> = {};

    if (fs.existsSync(this.backendEnvPath)) {
      backendConfig = this.parseEnv(
        fs.readFileSync(this.backendEnvPath, 'utf8'),
      );
    }
    if (fs.existsSync(this.frontendEnvPath)) {
      frontendConfig = this.parseEnv(
        fs.readFileSync(this.frontendEnvPath, 'utf8'),
      );
    }

    return {
      backendPort: backendConfig['PORT'] || '4000',
      frontendPort: frontendConfig['PORT'] || '3000',
      logCleanupIntervalHours:
        backendConfig['LOG_CLEANUP_INTERVAL_HOURS'] || '1',
      logRetentionDays: backendConfig['LOG_RETENTION_DAYS'] || '10',
    };
  }

  async updateConfig(update: {
    backendPort?: string;
    frontendPort?: string;
    logCleanupIntervalHours?: string | number;
    logRetentionDays?: string | number;
  }) {
    // Read raw content to preserve comments and structure
    let backendContent = fs.existsSync(this.backendEnvPath)
      ? fs.readFileSync(this.backendEnvPath, 'utf8')
      : '';
    let frontendContent = fs.existsSync(this.frontendEnvPath)
      ? fs.readFileSync(this.frontendEnvPath, 'utf8')
      : '';

    const currentBackendConfig = this.parseEnv(backendContent);
    const currentFrontendConfig = this.parseEnv(frontendContent);

    const backendPort =
      update.backendPort || currentBackendConfig['PORT'] || '4000';
    const frontendPort =
      update.frontendPort || currentFrontendConfig['PORT'] || '3000';
    for (const [label, value] of [
      ['Backend port', backendPort],
      ['Frontend port', frontendPort],
    ]) {
      const port = Number(value);
      if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
        throw new BadRequestException(`${label} must be between 1 and 65535`);
      }
    }

    // Update Backend Config
    backendContent = this.updateEnvVariable(
      backendContent,
      'PORT',
      backendPort,
    );
    // Only rewrite localhost URLs; a remote deployment's public URLs are left as configured.
    backendContent = this.updateEnvVariable(
      backendContent,
      'FRONTEND_URL',
      this.replaceLocalhostPort(
        currentBackendConfig['FRONTEND_URL'],
        frontendPort,
      ),
    );

    // Update Google Callback URL if it exists
    // We parse the current content to check if the key exists and get its current value
    const currentBackendConfigAfterPort = this.parseEnv(backendContent);
    const currentCallbackUrl =
      currentBackendConfigAfterPort['GOOGLE_CALLBACK_URL'];
    if (currentCallbackUrl) {
      const newCallbackUrl = currentCallbackUrl.replace(
        /http:\/\/localhost:\d+/,
        `http://localhost:${backendPort}`,
      );
      backendContent = this.updateEnvVariable(
        backendContent,
        'GOOGLE_CALLBACK_URL',
        newCallbackUrl,
      );
    }

    // Log cleanup settings (stored in backend .env)
    const intervalHoursRaw =
      update.logCleanupIntervalHours ??
      currentBackendConfig['LOG_CLEANUP_INTERVAL_HOURS'] ??
      '1';
    const retentionDaysRaw =
      update.logRetentionDays ??
      currentBackendConfig['LOG_RETENTION_DAYS'] ??
      '10';
    const intervalHours = String(intervalHoursRaw);
    const retentionDays = String(retentionDaysRaw);
    backendContent = this.updateEnvVariable(
      backendContent,
      'LOG_CLEANUP_INTERVAL_HOURS',
      intervalHours,
    );
    backendContent = this.updateEnvVariable(
      backendContent,
      'LOG_RETENTION_DAYS',
      retentionDays,
    );

    // Update Frontend Config
    frontendContent = this.updateEnvVariable(
      frontendContent,
      'PORT',
      frontendPort,
    );
    frontendContent = this.updateEnvVariable(
      frontendContent,
      'NEXT_PUBLIC_BACKEND_URL',
      this.replaceLocalhostPort(
        currentFrontendConfig['NEXT_PUBLIC_BACKEND_URL'],
        backendPort,
      ),
    );

    // Write files
    writeFileAtomicSync(this.backendEnvPath, backendContent);
    writeFileAtomicSync(this.frontendEnvPath, frontendContent);

    return {
      success: true,
      message: 'Configuration updated. Please restart both servers.',
    };
  }

  /** Swaps the port of localhost URLs (comma-separated lists too); other URLs are kept unchanged. */
  private replaceLocalhostPort(
    current: string | undefined,
    port: string,
  ): string {
    if (!current) return `http://localhost:${port}`;
    return current
      .split(',')
      .map((entry) =>
        entry
          .trim()
          .replace(
            /^(https?:\/\/(?:localhost|127\.0\.0\.1))(?::\d+)?(?=\/|$)/,
            `$1:${port}`,
          ),
      )
      .join(',');
  }

  private resolveLogPath(relativeLogPath: string): string {
    if (!relativeLogPath || typeof relativeLogPath !== 'string') {
      throw new BadRequestException('Invalid log path');
    }

    // normalize and prevent absolute paths
    const fullPath = resolveInside(this.logsRootPath, relativeLogPath);
    if (
      fullPath === this.logsRootPath ||
      !isInside(this.logsRootPath, fullPath)
    ) {
      throw new BadRequestException('Access denied');
    }
    return fullPath;
  }

  async listLogFiles() {
    const results: Array<{ path: string; size: number; updatedAt: string }> =
      [];

    const walk = async (dir: string, prefix: string): Promise<void> => {
      let entries: fs.Dirent[];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;

        if (entry.isDirectory()) {
          await walk(full, rel);
          continue;
        }

        // only log-like files
        if (!entry.isFile() || !/\.(log|txt|json)$/i.test(entry.name)) continue;

        const stat = await fsp.stat(full);
        results.push({
          path: rel,
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      }
    };

    await walk(this.logsRootPath, '');

    return results.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  async readLogTail(relativeLogPath: string, maxLines: number = 500) {
    const fullPath = this.resolveLogPath(relativeLogPath);

    let stat: fs.Stats;
    try {
      stat = await fsp.stat(fullPath);
    } catch {
      throw new NotFoundException('Log file not found');
    }
    if (!stat.isFile()) {
      throw new BadRequestException('Not a file');
    }

    const safeLines = Number.isFinite(maxLines)
      ? Math.max(10, Math.min(5000, Math.floor(maxLines)))
      : 500;

    // Read at most the last 512KB to avoid loading huge files.
    const maxBytes = 512 * 1024;
    const start = Math.max(0, stat.size - maxBytes);
    const handle = await fsp.open(fullPath, 'r');
    try {
      const buf = Buffer.alloc(stat.size - start);
      await handle.read(buf, 0, buf.length, start);
      const lines = buf.toString('utf8').split(/\r?\n/);
      const tail = lines.slice(-safeLines).join('\n');
      return { path: relativeLogPath, lines: safeLines, content: tail };
    } finally {
      await handle.close();
    }
  }
}
