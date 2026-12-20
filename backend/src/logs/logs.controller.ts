import { Controller, Post, Body, HttpCode } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LogsService } from './logs.service';
import { FrontendLogDto } from './logs.dto';
import { SkipCsrf } from '../auth/csrf.guard';

// Browser error reports can arrive before sign-in, so these stay public but are size-limited and rate-limited.
@Controller('logs')
@SkipCsrf()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Post('error')
  @HttpCode(200)
  logError(@Body() body: FrontendLogDto) {
    this.logsService.logFrontendError(body);
    return { success: true };
  }

  @Post('info')
  @HttpCode(200)
  logInfo(@Body() body: FrontendLogDto) {
    this.logsService.logFrontendInfo(body);
    return { success: true };
  }
}
