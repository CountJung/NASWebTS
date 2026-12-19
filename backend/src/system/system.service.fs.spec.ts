import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { SystemService } from './system.service';

/** SystemService works relative to the process folder, so each test runs inside a temporary copy of it. */
describe('SystemService (filesystem)', () => {
  let base: string;
  let originalCwd: string;
  let service: SystemService;

  beforeEach(async () => {
    originalCwd = process.cwd();
    base = await fs.mkdtemp(path.join(os.tmpdir(), 'naswebts-system-'));
    await fs.mkdir(path.join(base, 'backend', 'logs'), { recursive: true });
    await fs.mkdir(path.join(base, 'frontend'), { recursive: true });
    process.chdir(path.join(base, 'backend'));
    service = new SystemService();
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await fs.rm(base, { recursive: true, force: true });
  });

  const readEnv = (relative: string) =>
    fs.readFile(path.join(base, relative), 'utf8');

  it('changes localhost ports but keeps public URLs of a remote deployment', async () => {
    await fs.writeFile(
      path.join(base, 'backend', '.env'),
      'PORT=4000\nFRONTEND_URL=https://nas.example.com,http://localhost:3000\nGOOGLE_CALLBACK_URL=http://localhost:4000/api/auth/google/callback\n',
    );
    await fs.writeFile(
      path.join(base, 'frontend', '.env.local'),
      'PORT=3000\nNEXT_PUBLIC_BACKEND_URL=https://nas.example.com\n',
    );

    await service.updateConfig({ backendPort: '4100', frontendPort: '3100' });

    const backend = await readEnv('backend/.env');
    expect(backend).toContain('PORT=4100');
    expect(backend).toContain(
      'FRONTEND_URL=https://nas.example.com,http://localhost:3100',
    );
    expect(backend).toContain(
      'GOOGLE_CALLBACK_URL=http://localhost:4100/api/auth/google/callback',
    );
    const frontend = await readEnv('frontend/.env.local');
    expect(frontend).toContain('PORT=3100');
    expect(frontend).toContain(
      'NEXT_PUBLIC_BACKEND_URL=https://nas.example.com',
    );
  });

  it('rejects ports outside 1-65535', async () => {
    await expect(
      service.updateConfig({ backendPort: '70000' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('reads log tails only inside the logs folder', async () => {
    await fs.writeFile(
      path.join(base, 'backend', 'logs', 'app.log'),
      'one\ntwo\nthree',
    );
    await fs.writeFile(path.join(base, 'backend', '.env'), 'JWT_SECRET=secret');

    const tail = await service.readLogTail('app.log', 10);
    expect(tail.content).toContain('three');
    expect((await service.listLogFiles()).map((f) => f.path)).toEqual([
      'app.log',
    ]);
    await expect(service.readLogTail('../.env')).rejects.toThrow(
      BadRequestException,
    );
  });
});
