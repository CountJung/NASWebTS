import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginCodeStore } from './login-code.store';
import { ExchangeCodeDto } from './auth.dto';
import { getFrontendUrl } from '../config/app-config';

@Controller('auth')
@Throttle({ default: { limit: 20, ttl: 60_000 } })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly loginCodes: LoginCodeStore,
  ) {}

  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleAuth() {
    // Passport redirects to Google.
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthRedirect(@Req() req: Request, @Res() res: Response) {
    const frontendUrl = getFrontendUrl(this.configService);

    try {
      const { accessToken } = await this.authService.googleLogin(req);
      const code = this.loginCodes.issue(accessToken);
      res.redirect(
        `${frontendUrl}/auth/callback?code=${encodeURIComponent(code)}`,
      );
    } catch (e: unknown) {
      if (e instanceof Error && e.message === 'BANNED_USER') {
        res.redirect(`${frontendUrl}/login?error=banned`);
        return;
      }
      throw e;
    }
  }

  /** Swaps the one-time code from the redirect for the access token. */
  @Post('exchange')
  @HttpCode(200)
  exchange(@Body() body: ExchangeCodeDto) {
    const accessToken = this.loginCodes.redeem(body.code);
    if (!accessToken) {
      throw new UnauthorizedException('Sign-in code is invalid or expired');
    }
    return { accessToken };
  }
}
