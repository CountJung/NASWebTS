import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import type { Request, Response } from 'express';
import { FilesService } from './files.service';
import { DownloadTicketStore } from './download-ticket.store';
import { FileStreamController } from './file-stream.controller';
import { FilesController } from './files.controller';

describe('ticket downloads', () => {
  let root: string;
  let files: FilesService;
  let tickets: DownloadTicketStore;
  let stream: FileStreamController;
  let api: FilesController;

  const fakeRes = () => {
    const headers: Record<string, unknown> = {};
    return {
      headers,
      res: {
        set: (h: Record<string, unknown>) => Object.assign(headers, h),
      } as unknown as Response,
    };
  };
  const fakeReq = () =>
    ({}) as Request & { user?: unknown; auditPaths?: string[] };
  const user = { userId: 'u1', email: 'a@example.com', role: 'user' };
  const ticketFrom = (url: string) =>
    new URL(url, 'http://x').searchParams.get('ticket')!;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'naswebts-stream-'));
    await fs.mkdir(path.join(root, 'docs'));
    await fs.writeFile(path.join(root, 'docs', '보고서.txt'), 'hello');
    const config = {
      get: (k: string) => (k === 'ROOT_PATH' ? root : undefined),
    } as ConfigService;
    files = new FilesService(config);
    tickets = new DownloadTicketStore();
    stream = new FileStreamController(files, tickets);
    api = new FilesController(files, tickets);
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('streams a single file once, with its name and size, and records who downloaded it', async () => {
    const { url } = await api.createDownloadTicket(
      { paths: ['/docs/보고서.txt'] },
      { user },
    );
    const req = fakeReq();
    const { headers, res } = fakeRes();

    await stream.streamDownload({ ticket: ticketFrom(url) }, req, res);

    expect(headers['Content-Length']).toBe(5);
    expect(String(headers['Content-Disposition'])).toContain(
      encodeURIComponent('보고서.txt'),
    );
    expect(req.user).toEqual(user);
    expect(req.auditPaths).toEqual(['/docs/보고서.txt']);

    await expect(
      stream.streamDownload(
        { ticket: ticketFrom(url) },
        fakeReq(),
        fakeRes().res,
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('streams folders and multiple items as a zip', async () => {
    const { url } = await api.createDownloadTicket(
      { paths: ['/docs'] },
      { user },
    );
    const { headers, res } = fakeRes();

    await stream.streamDownload({ ticket: ticketFrom(url) }, fakeReq(), res);

    expect(headers['Content-Type']).toBe('application/zip');
  });

  it('refuses tickets for missing or outside paths, and expired tickets', async () => {
    await expect(
      api.createDownloadTicket({ paths: ['/missing.txt'] }, { user }),
    ).rejects.toThrow('File not found');
    await expect(
      api.createDownloadTicket({ paths: ['../etc/passwd'] }, { user }),
    ).rejects.toThrow('outside the storage root');

    const old = tickets.issue(user, ['/docs/보고서.txt'], Date.now() - 120_000);
    await expect(
      stream.streamDownload({ ticket: old }, fakeReq(), fakeRes().res),
    ).rejects.toThrow(UnauthorizedException);
  });
});
