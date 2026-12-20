import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import { existsSync } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FilesService } from './files.service';

/** Exercises FilesService against a real temporary folder. */
describe('FilesService (filesystem)', () => {
  let base: string;
  let root: string;
  let service: FilesService;

  const write = async (relative: string, content = 'x') => {
    const full = path.join(root, relative);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  };
  const exists = (relative: string) => existsSync(path.join(root, relative));

  beforeEach(async () => {
    base = await fs.mkdtemp(path.join(os.tmpdir(), 'naswebts-files-'));
    root = path.join(base, 'nas');
    await fs.mkdir(path.join(root, '.trash'), { recursive: true });
    // A sibling folder whose name starts with the root's name must stay unreachable.
    await fs.mkdir(path.join(base, 'nas-secret'), { recursive: true });
    await fs.writeFile(path.join(base, 'nas-secret', 'key.txt'), 'secret');
    await fs.writeFile(path.join(base, 'outside.txt'), 'outside');
    const config = {
      get: (key: string) => (key === 'ROOT_PATH' ? root : undefined),
    } as ConfigService;
    service = new FilesService(config);
  });

  afterEach(async () => {
    await fs.rm(base, { recursive: true, force: true });
  });

  describe('path traversal', () => {
    it.each([
      '../',
      '/../nas-secret',
      '../outside.txt',
      'docs/../../outside.txt',
    ])('refuses to list %p', async (p) => {
      await expect(service.listFiles(p)).rejects.toThrow(BadRequestException);
    });

    it('works with folders whose names start with two dots', async () => {
      await service.createDirectory('/', '..foo');
      await write('..foo/inner.txt', 'ok');

      const listing = await service.listFiles('/..foo');
      expect(listing.map((f) => f.name)).toEqual(['inner.txt']);
      await service.renameFile('/..foo/inner.txt', '..bar.txt');
      expect(exists('..foo/..bar.txt')).toBe(true);
    });

    it('refuses to download outside the root', async () => {
      await expect(
        service.downloadFile('../nas-secret/key.txt'),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses to rename to a name with a path in it', async () => {
      await write('a.txt');
      await expect(
        service.renameFile('/a.txt', '../escaped.txt'),
      ).rejects.toThrow(BadRequestException);
      expect(existsSync(path.join(base, 'escaped.txt'))).toBe(false);
    });

    it('refuses to restore a trash name that walks out of the trash', async () => {
      await expect(service.restoreFile('../../outside.txt')).rejects.toThrow(
        BadRequestException,
      );
      expect(existsSync(path.join(base, 'outside.txt'))).toBe(true);
    });

    it('restores to the root when trash metadata points outside storage', async () => {
      await write('.trash/evil.txt');
      await fs.writeFile(
        path.join(root, '.trash', 'evil.txt.meta'),
        JSON.stringify({ originalPath: '../../outside-dir/evil.txt' }),
      );
      await service.restoreFile('evil.txt');
      expect(exists('evil.txt')).toBe(true);
      expect(existsSync(path.join(base, 'outside-dir'))).toBe(false);
    });

    it('does not list the trash folder through the normal file list', async () => {
      await expect(service.listFiles('/.trash')).rejects.toThrow(
        BadRequestException,
      );
      const rootListing = await service.listFiles('/');
      expect(rootListing.map((f) => f.name)).not.toContain('.trash');
    });
  });

  describe('trash and restore', () => {
    it('moves a deleted file to trash with metadata and restores it to the same folder', async () => {
      await write('docs/report.pdf', 'pdf');
      await service.deleteFile('/docs/report.pdf');

      expect(exists('docs/report.pdf')).toBe(false);
      const trash = await service.getTrashFiles();
      expect(trash).toHaveLength(1);
      expect(trash[0]).toMatchObject({
        name: 'report.pdf',
        originalPath: 'docs/report.pdf',
      });

      await service.restoreFile('report.pdf');
      expect(exists('docs/report.pdf')).toBe(true);
      expect(exists('.trash/report.pdf.meta')).toBe(false);
    });

    it('recreates a missing original folder on restore', async () => {
      await write('gone/a.txt');
      await service.deleteFile('/gone/a.txt');
      await fs.rm(path.join(root, 'gone'), { recursive: true });

      await service.restoreFile('a.txt');
      expect(exists('gone/a.txt')).toBe(true);
    });

    it('keeps both files when a restored name already exists', async () => {
      await write('a.txt', 'old');
      await service.deleteFile('/a.txt');
      await write('a.txt', 'new');

      await service.restoreFile('a.txt');
      expect(await fs.readFile(path.join(root, 'a.txt'), 'utf8')).toBe('new');
      expect(await fs.readFile(path.join(root, 'a (1).txt'), 'utf8')).toBe(
        'old',
      );
    });

    it('numbers duplicate names inside the trash', async () => {
      await write('one/a.txt');
      await write('two/a.txt');
      await service.deleteFile('/one/a.txt');
      await service.deleteFile('/two/a.txt');

      const names = (await service.getTrashFiles()).map((f) => f.name).sort();
      expect(names).toEqual(['a (1).txt', 'a.txt']);
    });

    it('deletes items in the trash permanently, with their metadata', async () => {
      await write('a.txt');
      await service.deleteFile('/a.txt');
      await service.deleteFile('/.trash/a.txt');

      expect(exists('.trash/a.txt')).toBe(false);
      expect(exists('.trash/a.txt.meta')).toBe(false);
    });

    it('refuses to delete the storage root or the trash folder itself', async () => {
      await expect(service.deleteFile('/')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.deleteFile('/.trash')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('reports missing files as not found', async () => {
      await expect(service.deleteFile('/nope.txt')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.restoreFile('nope.txt')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('reports partial failures for bulk restore and delete', async () => {
      await write('a.txt');
      await service.deleteFile('/a.txt');

      const restored = await service.restoreMultipleFiles([
        'a.txt',
        'missing.txt',
      ]);
      expect(restored.succeeded).toEqual(['a.txt']);
      expect(restored.failed.map((f) => f.name)).toEqual(['missing.txt']);

      const deleted = await service.deleteMultipleFiles([
        '/a.txt',
        '/missing.txt',
      ]);
      expect(deleted.succeeded).toEqual(['/a.txt']);
      expect(deleted.failed).toHaveLength(1);
    });
  });

  describe('rename', () => {
    it('renames a file, including Korean names', async () => {
      await write('a.txt');
      await service.renameFile('/a.txt', '보고서.txt');
      expect(exists('보고서.txt')).toBe(true);
    });

    it('refuses to overwrite an existing item', async () => {
      await write('a.txt', 'a');
      await write('b.txt', 'b');
      await expect(service.renameFile('/a.txt', 'b.txt')).rejects.toThrow(
        ConflictException,
      );
      expect(await fs.readFile(path.join(root, 'b.txt'), 'utf8')).toBe('b');
    });

    it('rejects invalid names and the root', async () => {
      await write('a.txt');
      await expect(service.renameFile('/a.txt', 'bad:name')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.renameFile('/', 'x')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.renameFile('/missing.txt', 'x.txt')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create folder', () => {
    it('creates a folder and reports duplicates as a conflict', async () => {
      await service.createDirectory('/', '사진');
      expect(exists('사진')).toBe(true);
      await expect(service.createDirectory('/', '사진')).rejects.toThrow(
        ConflictException,
      );
    });

    it.each(['..', 'a/b', '', 'CON'])(
      'rejects the folder name %p',
      async (name) => {
        await expect(service.createDirectory('/', name)).rejects.toThrow(
          BadRequestException,
        );
      },
    );
  });

  describe('upload', () => {
    // Multer reports UTF-8 file names decoded as latin1.
    const multerName = (name: string) =>
      Buffer.from(name, 'utf8').toString('latin1');

    it('moves a streamed temp file into place and keeps Korean names', async () => {
      const tmp = path.join(base, 'upload.tmp');
      await fs.writeFile(tmp, 'data');

      const result = await service.uploadFile(
        { originalname: multerName('사진.jpg'), path: tmp },
        '/',
      );

      expect(result.name).toBe('사진.jpg');
      expect(await fs.readFile(path.join(root, '사진.jpg'), 'utf8')).toBe(
        'data',
      );
      expect(existsSync(tmp)).toBe(false);
    });

    it('never overwrites: a duplicate name gets a number', async () => {
      await write('a.txt', 'old');
      const result = await service.uploadFile(
        { originalname: 'a.txt', buffer: Buffer.from('new') },
        '/',
      );
      expect(result.name).toBe('a (1).txt');
      expect(await fs.readFile(path.join(root, 'a.txt'), 'utf8')).toBe('old');
    });

    it('rejects uploads into the trash or outside storage, and cleans up the temp file', async () => {
      const tmp = path.join(base, 'upload2.tmp');
      await fs.writeFile(tmp, 'data');
      await expect(
        service.uploadFile({ originalname: 'a.txt', path: tmp }, '/.trash'),
      ).rejects.toThrow(BadRequestException);
      expect(existsSync(tmp)).toBe(false);

      await expect(
        service.uploadFile(
          { originalname: 'a.txt', buffer: Buffer.from('x') },
          '/../',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects unsafe file names and missing folders', async () => {
      await expect(
        service.uploadFile(
          { originalname: 'CON', buffer: Buffer.from('x') },
          '/',
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.uploadFile(
          { originalname: 'a.txt', buffer: Buffer.from('x') },
          '/missing',
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(service.uploadFile(undefined, '/')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('download', () => {
    it('rejects folders and missing files', async () => {
      await fs.mkdir(path.join(root, 'dir'));
      await expect(service.downloadFile('/dir')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.downloadFile('/missing.txt')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('validates every zip path before streaming', async () => {
      await write('a.txt');
      await expect(
        service.downloadMultipleFiles(['/a.txt', '../outside.txt']),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.downloadMultipleFiles(['/missing.txt']),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
