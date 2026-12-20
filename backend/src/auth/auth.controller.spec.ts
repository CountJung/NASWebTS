import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { LoginCodeStore } from './login-code.store';
import type { Request, Response } from 'express';

describe('AuthController', () => {
  let controller: AuthController;
  let codes: LoginCodeStore;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            googleLogin: jest.fn(),
          },
        },
        LoginCodeStore,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    codes = module.get(LoginCodeStore);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  const fakeRes = () => {
    const cookies: Record<
      string,
      { value: string; options: Record<string, unknown> }
    > = {};
    const cleared: string[] = [];
    return {
      cookies,
      cleared,
      res: {
        cookie: (
          name: string,
          value: string,
          options: Record<string, unknown>,
        ) => {
          cookies[name] = { value, options };
        },
        clearCookie: (name: string) => cleared.push(name),
      } as unknown as Response,
    };
  };
  const plainReq = (cookie?: string) =>
    ({
      secure: false,
      headers: cookie ? { cookie } : {},
    }) as unknown as Request;

  it('exchanges a sign-in code for an httpOnly session cookie exactly once', () => {
    const code = codes.issue('jwt-token');
    const { cookies, res } = fakeRes();

    const result = controller.exchange({ code }, plainReq(), res);

    // The token is only in the httpOnly cookie, never in the response body.
    expect(result).toEqual({ csrfToken: cookies.nas_csrf.value });
    expect(JSON.stringify(result)).not.toContain('jwt-token');
    expect(cookies.nas_session).toMatchObject({
      value: 'jwt-token',
      options: { httpOnly: true, sameSite: 'lax', secure: false, path: '/' },
    });
    expect(cookies.nas_csrf.options.httpOnly).toBe(false);
    expect(() =>
      controller.exchange({ code }, plainReq(), fakeRes().res),
    ).toThrow(UnauthorizedException);
  });

  it('returns the CSRF token of an existing session and clears both cookies on logout', () => {
    expect(controller.csrf(plainReq('nas_session=t; nas_csrf=abc'))).toEqual({
      csrfToken: 'abc',
    });
    expect(() => controller.csrf(plainReq('nas_csrf=abc'))).toThrow(
      UnauthorizedException,
    );

    const { cleared, res } = fakeRes();
    controller.logout(plainReq('nas_session=t'), res);
    expect(cleared.sort()).toEqual(['nas_csrf', 'nas_session']);
  });

  it('rejects expired codes', () => {
    const issuedAt = Date.now() - 120_000;
    const code = codes.issue('jwt-token', issuedAt);

    expect(codes.redeem(code)).toBeNull();
  });
});
