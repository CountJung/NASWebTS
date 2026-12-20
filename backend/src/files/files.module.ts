import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import * as path from 'path';
import { mkdirSync } from 'fs';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { FileStreamController } from './file-stream.controller';
import { DownloadTicketStore } from './download-ticket.store';
import { AuditModule } from '../audit/audit.module';
import { FileAuditInterceptor } from '../audit/file-audit.interceptor';
import { readUploadLimits } from '../config/app-config';

@Module({
  imports: [
    AuditModule,
    // Uploads stream to a temporary file on disk instead of being buffered in memory,
    // then FilesService moves them into place.
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const limits = readUploadLimits(config);
        const tmpDir =
          config.get<string>('UPLOAD_TMP_DIR') ||
          path.join(os.tmpdir(), 'naswebts-uploads');
        mkdirSync(tmpDir, { recursive: true });
        return {
          storage: diskStorage({ destination: tmpDir }),
          limits: {
            files: 1,
            fields: 10,
            fieldSize: 64 * 1024,
            ...(limits.maxFileSizeBytes
              ? { fileSize: limits.maxFileSizeBytes }
              : {}),
          },
        };
      },
    }),
  ],
  controllers: [FilesController, FileStreamController],
  providers: [FilesService, FileAuditInterceptor, DownloadTicketStore],
})
export class FilesModule {}
