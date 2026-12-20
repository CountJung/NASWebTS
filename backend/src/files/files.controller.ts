import {
  Controller,
  Get,
  Query,
  Res,
  Post,
  Body,
  Delete,
  UseInterceptors,
  UploadedFile,
  Patch,
  StreamableFile,
  UseGuards,
  Req,
} from '@nestjs/common';
import { FilesService } from './files.service';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/user.interface';
import { FileAuditInterceptor } from '../audit/file-audit.interceptor';
import {
  CreateDirectoryDto,
  PathQueryDto,
  PathsBodyDto,
  RenameDto,
  RequiredPathQueryDto,
  RestoreDto,
  RestoreMultipleDto,
  UploadBodyDto,
} from './files.dto';
import { contentDisposition } from './content-disposition';
import { DownloadTicketStore } from './download-ticket.store';

@Controller('files')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@UseInterceptors(FileAuditInterceptor)
export class FilesController {
  constructor(
    private readonly filesService: FilesService,
    private readonly downloadTickets: DownloadTicketStore,
  ) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async listFiles(@Query() query: PathQueryDto) {
    return this.filesService.listFiles(query.path);
  }

  @Get('recent')
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async getRecentFiles() {
    return this.filesService.getRecentFiles();
  }

  @Get('trash')
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async getTrashFiles() {
    return this.filesService.getTrashFiles();
  }

  @Get('download')
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async downloadFile(
    @Query() query: RequiredPathQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, fileName, size } = await this.filesService.downloadFile(
      query.path,
    );

    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': contentDisposition(fileName),
      'Content-Length': size,
    });

    return stream;
  }

  @Post('download-multiple')
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async downloadMultipleFiles(
    @Body() body: PathsBodyDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, fileName } = await this.filesService.downloadMultipleFiles(
      body.paths,
    );

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': contentDisposition(fileName),
    });

    return new StreamableFile(stream);
  }

  /**
   * Checks the paths and returns a one-time link the browser can download from directly
   * (streamed to disk, so large files do not have to fit in browser memory).
   */
  @Post('download-ticket')
  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.GUEST)
  async createDownloadTicket(
    @Body() body: PathsBodyDto,
    @Req() req: { user?: { userId?: string; email?: string; role?: string } },
  ) {
    await this.filesService.assertDownloadable(body.paths);
    const ticket = this.downloadTickets.issue(req.user ?? {}, body.paths);
    return { url: `/api/files/stream?ticket=${encodeURIComponent(ticket)}` };
  }

  @Post('mkdir')
  @Roles(UserRole.ADMIN, UserRole.USER)
  async createDirectory(@Body() body: CreateDirectoryDto) {
    return this.filesService.createDirectory(body.path ?? '/', body.name);
  }

  @Post('restore')
  @Roles(UserRole.ADMIN, UserRole.USER)
  async restoreFile(@Body() body: RestoreDto) {
    return this.filesService.restoreFile(body.fileName);
  }

  @Post('restore-multiple')
  @Roles(UserRole.ADMIN, UserRole.USER)
  async restoreMultipleFiles(@Body() body: RestoreMultipleDto) {
    return this.filesService.restoreMultipleFiles(body.fileNames);
  }

  @Delete()
  @Roles(UserRole.ADMIN, UserRole.USER)
  async deleteFile(@Query() query: RequiredPathQueryDto) {
    return this.filesService.deleteFile(query.path);
  }

  @Post('delete-multiple')
  @Roles(UserRole.ADMIN, UserRole.USER)
  async deleteMultipleFiles(@Body() body: PathsBodyDto) {
    return this.filesService.deleteMultipleFiles(body.paths);
  }

  @Patch('rename')
  @Roles(UserRole.ADMIN, UserRole.USER)
  async renameFile(@Body() body: RenameDto) {
    return this.filesService.renameFile(body.path, body.newName);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @Roles(UserRole.ADMIN, UserRole.USER)
  async uploadFile(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: UploadBodyDto,
  ) {
    return this.filesService.uploadFile(file, body.path ?? '/');
  }
}
