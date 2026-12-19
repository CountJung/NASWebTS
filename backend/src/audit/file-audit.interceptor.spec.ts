import {
  CallHandler,
  ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { AuditService, FileAuditEvent } from './audit.service';
import { FileAuditInterceptor } from './file-audit.interceptor';

describe('FileAuditInterceptor', () => {
  const events: FileAuditEvent[] = [];
  const audit = {
    logFileAction: (e: FileAuditEvent) => events.push(e),
  } as unknown as AuditService;
  const interceptor = new FileAuditInterceptor(audit);

  const contextFor = (handlerName: string, req: Record<string, unknown>) =>
    ({
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({ name: handlerName }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    events.length = 0;
  });

  it('records the request id, user, path and the uploaded file read after the handler ran', async () => {
    const req: Record<string, unknown> = {
      id: 'req-12345678',
      user: { userId: 'u1', email: 'a@example.com', role: 'user' },
      query: {},
      body: { path: '/docs' },
    };
    const handler: CallHandler = {
      handle: () => {
        // Multer attaches the file during the handler call, after the interceptor started.
        req.file = {
          originalname: Buffer.from('사진.jpg', 'utf8').toString('latin1'),
          size: 42,
        };
        return of({ name: '사진.jpg' });
      },
    };

    await lastValueFrom(
      interceptor.intercept(contextFor('uploadFile', req), handler),
    );

    expect(events[0]).toMatchObject({
      action: 'UPLOAD',
      success: true,
      requestId: 'req-12345678',
      userId: 'u1',
      path: '/docs',
      fileName: '사진.jpg',
      fileSize: 42,
    });
  });

  it('keeps HTTP error messages but hides other error details', async () => {
    const run = (error: unknown) =>
      lastValueFrom(
        interceptor.intercept(
          contextFor('deleteFile', { query: { path: '/x' } }),
          { handle: () => throwError(() => error) },
        ),
      ).catch(() => undefined);

    await run(new NotFoundException('File or directory not found'));
    await run(
      Object.assign(
        new Error("EACCES: permission denied, open '/Users/me/nas/x'"),
        { code: 'EACCES' },
      ),
    );

    expect(events.map((e) => e.errorMessage)).toEqual([
      'File or directory not found',
      'Internal error (EACCES)',
    ]);
  });
});
