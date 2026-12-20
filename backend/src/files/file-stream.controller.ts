import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { FilesService } from './files.service';
import { DownloadTicketStore } from './download-ticket.store';
import { TicketQueryDto } from './files.dto';
import { FileAuditInterceptor } from '../audit/file-audit.interceptor';
import { contentDisposition } from './content-disposition';

/**
 * Browser-native downloads. Authorised by a one-time ticket from POST /files/download-ticket
 * instead of the bearer token, because a link or navigation cannot send that header.
 */
@Controller('files/stream')
@UseInterceptors(FileAuditInterceptor)
export class FileStreamController {
  constructor(
    private readonly filesService: FilesService,
    private readonly tickets: DownloadTicketStore,
  ) {}

  @Get()
  async streamDownload(
    @Query() query: TicketQueryDto,
    @Req() req: Request & { user?: unknown; auditPaths?: string[] },
    @Res({ passthrough: true }) res: Response,
  ) {
    const ticket = this.tickets.redeem(query.ticket);
    if (!ticket) {
      throw new UnauthorizedException('Download link is invalid or expired');
    }
    // Lets the audit log record who downloaded what.
    req.user = ticket.user;
    req.auditPaths = ticket.paths;

    const [first] = ticket.paths;
    if (ticket.paths.length === 1 && (await this.filesService.isFile(first))) {
      const { stream, fileName, size } =
        await this.filesService.downloadFile(first);
      res.set({
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': contentDisposition(fileName),
        'Content-Length': size,
        'Cache-Control': 'no-store',
      });
      return stream;
    }

    const { stream, fileName } = await this.filesService.downloadMultipleFiles(
      ticket.paths,
    );
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': contentDisposition(fileName),
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(stream);
  }
}
