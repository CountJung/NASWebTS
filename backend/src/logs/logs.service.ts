import { Injectable, Logger } from '@nestjs/common';
import type { FrontendLogDto } from './logs.dto';

/** Keeps one log entry on one line, so a client cannot forge extra log lines. */
function oneLine(value: string | undefined, max: number): string {
  if (!value) return '';
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** Drops query strings and fragments, which may carry sign-in codes or other secrets. */
function safeUrl(value: string | undefined): string {
  if (!value) return '';
  try {
    const url = new URL(value);
    return oneLine(`${url.origin}${url.pathname}`, 500);
  } catch {
    return oneLine(value.split(/[?#]/)[0], 500);
  }
}

@Injectable()
export class LogsService {
  private readonly logger = new Logger('Frontend');

  logFrontendError(data: FrontendLogDto) {
    this.logger.error(
      `[Frontend Error] ${oneLine(data.message, 2000)} - URL: ${safeUrl(data.url)} - User: ${oneLine(data.user, 200) || 'Anonymous'}`,
      data.stack ? data.stack.slice(0, 8000) : undefined,
    );
  }

  logFrontendInfo(data: FrontendLogDto) {
    this.logger.log(
      `[Frontend Info] ${oneLine(data.message, 2000)} - URL: ${safeUrl(data.url)} - User: ${oneLine(data.user, 200) || 'Anonymous'}`,
    );
  }
}
