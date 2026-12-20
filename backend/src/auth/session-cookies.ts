import { randomBytes, timingSafeEqual } from 'crypto';
import type { CookieOptions, Request, Response } from 'express';
import type { ConfigService } from '@nestjs/config';

/** httpOnly cookie holding the JWT. Scripts on the page can never read it. */
export const SESSION_COOKIE = 'nas_session';
/** Readable cookie with the CSRF token; the frontend echoes it in X-CSRF-Token on writes. */
export const CSRF_COOKIE = 'nas_csrf';
export const CSRF_HEADER = 'x-csrf-token';

/** Matches the JWT lifetime set in AuthModule. */
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Minimal Cookie header parser (avoids an extra dependency). */
export function readCookie(
  req: Pick<Request, 'headers'>,
  name: string,
): string | undefined {
  const header = req.headers?.cookie;
  if (typeof header !== 'string') return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    const value = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return undefined;
}

/**
 * Secure cookies need HTTPS. COOKIE_SECURE=true/false forces it; the default ("auto") follows the
 * request, which on the plain-HTTP LAN setup means not Secure, and behind an HTTPS proxy with
 * TRUST_PROXY=true means Secure.
 */
function isSecure(
  req: Pick<Request, 'secure'>,
  config: ConfigService,
): boolean {
  const setting = (config.get<string>('COOKIE_SECURE') ?? 'auto').toLowerCase();
  if (setting === 'true') return true;
  if (setting === 'false') return false;
  return Boolean(req.secure);
}

function baseOptions(
  req: Pick<Request, 'secure'>,
  config: ConfigService,
): CookieOptions {
  return {
    sameSite: 'lax',
    secure: isSecure(req, config),
    path: '/',
  };
}

/** Sets the session and CSRF cookies; returns the CSRF token for the client to keep in memory. */
export function setSessionCookies(
  req: Pick<Request, 'secure'>,
  res: Pick<Response, 'cookie'>,
  config: ConfigService,
  token: string,
): string {
  const csrfToken = randomBytes(32).toString('base64url');
  const options = baseOptions(req, config);
  res.cookie(SESSION_COOKIE, token, {
    ...options,
    httpOnly: true,
    maxAge: SESSION_MAX_AGE_MS,
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    ...options,
    httpOnly: false,
    maxAge: SESSION_MAX_AGE_MS,
  });
  return csrfToken;
}

export function clearSessionCookies(
  req: Pick<Request, 'secure'>,
  res: Pick<Response, 'clearCookie'>,
  config: ConfigService,
): void {
  const options = baseOptions(req, config);
  res.clearCookie(SESSION_COOKIE, { ...options, httpOnly: true });
  res.clearCookie(CSRF_COOKIE, options);
}

/** Constant-time comparison of the CSRF header with the CSRF cookie. */
export function csrfMatches(req: Pick<Request, 'headers'>): boolean {
  const cookie = readCookie(req, CSRF_COOKIE);
  const header = req.headers?.[CSRF_HEADER];
  if (!cookie || typeof header !== 'string' || header.length !== cookie.length)
    return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(cookie));
}
