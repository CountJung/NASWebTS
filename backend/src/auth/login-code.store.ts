import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

const CODE_TTL_MS = 60_000;

/**
 * Short-lived, single-use codes that stand in for the access token in the OAuth redirect URL.
 * The token itself never appears in a URL, so it cannot leak through browser history, logs or referrers.
 * Codes live in memory, which suits the single-instance deployment this app targets.
 */
@Injectable()
export class LoginCodeStore {
  private readonly codes = new Map<
    string,
    { token: string; expiresAt: number }
  >();

  issue(token: string, now = Date.now()): string {
    this.prune(now);
    const code = randomBytes(32).toString('base64url');
    this.codes.set(code, { token, expiresAt: now + CODE_TTL_MS });
    return code;
  }

  /** Returns the token for a valid code and invalidates the code. */
  redeem(code: string, now = Date.now()): string | null {
    const entry = this.codes.get(code);
    this.codes.delete(code);
    if (!entry || entry.expiresAt < now) return null;
    return entry.token;
  }

  private prune(now: number) {
    for (const [code, entry] of this.codes) {
      if (entry.expiresAt < now) this.codes.delete(code);
    }
  }
}
