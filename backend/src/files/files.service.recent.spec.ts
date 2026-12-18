import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { FilesService } from './files.service';

describe('FilesService.getRecentFiles', () => {
  let rootPath: string;
  let service: FilesService;

  beforeEach(async () => {
    rootPath = await fs.mkdtemp(path.join(os.tmpdir(), 'naswebts-recent-'));
    await fs.mkdir(path.join(rootPath, 'photos', '2024'), { recursive: true });
    await fs.mkdir(path.join(rootPath, '.trash'), { recursive: true });
    await fs.writeFile(path.join(rootPath, 'top.txt'), 'top');
    await fs.writeFile(
      path.join(rootPath, 'photos', '2024', 'top.txt'),
      'nested',
    );
    await fs.writeFile(path.join(rootPath, '.trash', 'deleted.txt'), 'gone');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FilesService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'ROOT_PATH' ? rootPath : undefined,
            ),
          },
        },
      ],
    }).compile();

    service = module.get<FilesService>(FilesService);
  });

  afterEach(async () => {
    await fs.rm(rootPath, { recursive: true, force: true });
  });

  it('returns each file with its root-relative path using forward slashes', async () => {
    const files = await service.getRecentFiles();
    const paths = files.map((f) => f.path).sort();

    expect(paths).toEqual(['photos/2024/top.txt', 'top.txt']);
  });

  it('skips the trash folder', async () => {
    const files = await service.getRecentFiles();

    expect(files.some((f) => f.name === 'deleted.txt')).toBe(false);
  });
});
