import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { AuditService, FileActionType, FileAuditEvent } from './audit.service';

function inferAction(handlerName: string): FileActionType {
  switch (handlerName) {
    case 'listFiles':
      return 'LIST';
    case 'getRecentFiles':
      return 'RECENT';
    case 'getTrashFiles':
      return 'TRASH';
    case 'downloadFile':
    case 'streamDownload':
      return 'DOWNLOAD';
    case 'createDownloadTicket':
      return 'DOWNLOAD_TICKET';
    case 'downloadMultipleFiles':
      return 'DOWNLOAD_MULTIPLE';
    case 'uploadFile':
      return 'UPLOAD';
    case 'createDirectory':
      return 'MKDIR';
    case 'deleteFile':
      return 'DELETE';
    case 'deleteMultipleFiles':
      return 'DELETE_MULTIPLE';
    case 'renameFile':
      return 'RENAME';
    case 'restoreFile':
      return 'RESTORE';
    case 'restoreMultipleFiles':
      return 'RESTORE_MULTIPLE';
    default:
      return 'LIST';
  }
}

const MAX_LISTED = 50;
const MAX_TEXT = 1024;

type AuditRequest = {
  id?: string;
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  user?: { userId?: string; email?: string; role?: string };
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  file?: { originalname?: string; size?: number };
  auditPaths?: string[];
};

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value.slice(0, MAX_TEXT) : undefined;

const list = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value
        .filter((v): v is string => typeof v === 'string')
        .slice(0, MAX_LISTED)
        .map((v) => v.slice(0, MAX_TEXT))
    : undefined;

/** Multer reports UTF-8 names decoded as latin1; decode so Korean names are readable in the audit log. */
const uploadName = (name: string | undefined): string | undefined =>
  name
    ? Buffer.from(name, 'latin1').toString('utf8').slice(0, MAX_TEXT)
    : undefined;

/**
 * HTTP errors carry user-facing messages; anything else (e.g. fs errors) may include absolute server paths,
 * so only its error code is recorded.
 */
const describeError = (err: unknown): string => {
  if (err instanceof HttpException) return err.message.slice(0, MAX_TEXT);
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : undefined;
  return code ? `Internal error (${code})` : 'Internal error';
};

@Injectable()
export class FileAuditInterceptor implements NestInterceptor {
  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<AuditRequest>();
    const action = inferAction(context.getHandler().name);
    const start = Date.now();

    // Built when the request finishes: the uploaded file is only parsed after this interceptor starts.
    const event = (): Omit<FileAuditEvent, 'success'> => {
      const body = req.body ?? {};
      const query = req.query ?? {};
      return {
        action,
        requestId: req.id,
        userId: req.user?.userId,
        email: req.user?.email,
        role: req.user?.role,
        ip: req.ip,
        userAgent: text(req.headers?.['user-agent']),
        path: text(query.path) ?? text(body.path),
        paths: list(body.paths) ?? list(req.auditPaths),
        fileName: text(body.fileName) ?? uploadName(req.file?.originalname),
        fileNames: list(body.fileNames),
        newName: text(body.newName) ?? text(body.name),
        fileSize:
          typeof req.file?.size === 'number' ? req.file.size : undefined,
        durationMs: Date.now() - start,
      };
    };

    return next.handle().pipe(
      tap(() => this.auditService.logFileAction({ ...event(), success: true })),
      catchError((err: unknown) => {
        this.auditService.logFileAction({
          ...event(),
          success: false,
          errorMessage: describeError(err),
        });
        return throwError(() => err);
      }),
    );
  }
}
