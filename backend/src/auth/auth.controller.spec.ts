import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { LoginCodeStore } from './login-code.store';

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

  it('exchanges a sign-in code for the token exactly once', () => {
    const code = codes.issue('jwt-token');

    expect(controller.exchange({ code })).toEqual({ accessToken: 'jwt-token' });
    expect(() => controller.exchange({ code })).toThrow(UnauthorizedException);
  });

  it('rejects expired codes', () => {
    const issuedAt = Date.now() - 120_000;
    const code = codes.issue('jwt-token', issuedAt);

    expect(codes.redeem(code)).toBeNull();
  });
});
