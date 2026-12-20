import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { csrfMatches, readCookie, SESSION_COOKIE } from './session-cookies';

const SKIP_CSRF = 'skipCsrf';

/** For endpoints that must work without a CSRF token: sign-in exchange, logout, public browser logs. */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF, true);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF check for cookie sessions. A request that changes something and is
 * authenticated only by the session cookie must also send the CSRF token in X-CSRF-Token.
 * SameSite=Lax already blocks other sites; this also covers other apps on the same host
 * (e.g. other NAS ports), which count as the same site.
 * Requests with an Authorization header (scripts) and requests without a session cookie are not affected.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;
    if (req.headers.authorization) return true;
    if (!readCookie(req, SESSION_COOKIE)) return true;
    if (csrfMatches(req)) return true;
    throw new ForbiddenException(
      'Missing or invalid CSRF token. Reload the page and try again.',
    );
  }
}
