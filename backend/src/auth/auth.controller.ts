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
import { SkipCsrf } from './csrf.guard';
import { getFrontendUrl } from '../config/app-config';
import {
  clearSessionCookies,
  CSRF_COOKIE,
  readCookie,
  SESSION_COOKIE,
  setSessionCookies,
} from './session-cookies';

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

  /**
   * Swaps the one-time code from the redirect for a session. The token goes into an httpOnly cookie,
   * so page scripts never see it; the response only carries the CSRF token for write requests.
   */
  @Post('exchange')
  @SkipCsrf()
  @HttpCode(200)
  exchange(
    @Body() body: ExchangeCodeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const accessToken = this.loginCodes.redeem(body.code);
    if (!accessToken) {
      throw new UnauthorizedException('Sign-in code is invalid or expired');
    }
    const csrfToken = setSessionCookies(
      req,
      res,
      this.configService,
      accessToken,
    );
    return { csrfToken };
  }

  /** Returns the CSRF token of the current session, e.g. after a page reload. */
  @Get('csrf')
  csrf(@Req() req: Request) {
    const csrfToken = readCookie(req, CSRF_COOKIE);
    if (!csrfToken || !readCookie(req, SESSION_COOKIE)) {
      throw new UnauthorizedException('Not signed in');
    }
    return { csrfToken };
  }

  /** Ends the browser session by clearing the cookies. */
  @Post('logout')
  @SkipCsrf()
  @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    clearSessionCookies(req, res, this.configService);
    return { success: true };
  }
}
