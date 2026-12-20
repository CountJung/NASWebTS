import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CsrfGuard } from './csrf.guard';
import { readCookie } from './session-cookies';

describe('CsrfGuard', () => {
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
  const guard = new CsrfGuard(reflector as unknown as Reflector);
  const contextFor = (method: string, headers: Record<string, string>) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ method, headers }) }),
      getHandler: () => undefined,
      getClass: () => undefined,
    }) as unknown as ExecutionContext;

  it('lets reads through', () => {
    expect(
      guard.canActivate(contextFor('GET', { cookie: 'nas_session=t' })),
    ).toBe(true);
  });

  it('requires a matching token for cookie-authenticated writes', () => {
    const cookie = 'nas_session=t; nas_csrf=token123';
    expect(() => guard.canActivate(contextFor('POST', { cookie }))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(
        contextFor('DELETE', { cookie, 'x-csrf-token': 'wrong!!!' }),
      ),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(
        contextFor('PATCH', { cookie, 'x-csrf-token': 'token123' }),
      ),
    ).toBe(true);
  });

  it('does not affect bearer-token clients or requests without a session', () => {
    expect(
      guard.canActivate(
        contextFor('POST', {
          cookie: 'nas_session=t',
          authorization: 'Bearer x',
        }),
      ),
    ).toBe(true);
    expect(guard.canActivate(contextFor('POST', {}))).toBe(true);
  });

  it('parses cookies with encoded values and ignores similar names', () => {
    const req = {
      headers: { cookie: 'xnas_csrf=no; nas_csrf=a%2Bb; other=1' },
    };
    expect(readCookie(req, 'nas_csrf')).toBe('a+b');
    expect(readCookie(req, 'missing')).toBeUndefined();
  });

  it('skips endpoints marked with SkipCsrf', () => {
    reflector.getAllAndOverride.mockReturnValueOnce(true);
    expect(
      guard.canActivate(contextFor('POST', { cookie: 'nas_session=t' })),
    ).toBe(true);
  });
});
