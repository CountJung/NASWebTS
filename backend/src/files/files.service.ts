import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  StreamableFile,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';
import { createReadStream, type Dirent, type Stats } from 'fs';
import archiver from 'archiver';
import {
  assertSafeName,
  isInside,
  isStrictlyInside,
  resolveInside,
  toClientRelative,
} from '../common/safe-path';

export interface FileInfo {
  name: string;
  type: 'file' | 'directory';
  size: number;
  createdAt: Date;
  updatedAt: Date;
  /** Path relative to the storage root, using '/' separators. Set by views that list files from many folders. */
  path?: string;
  /** For items in Trash: where the item will be restored to, relative to the storage root. */
  originalPath?: string;
}

export interface BulkResult {
  succeeded: string[];
  failed: { name: string; reason: string }[];
}

/** Minimal shape of an uploaded file; Multer gives either a buffer (memory) or a temp file path (disk). */
export interface UploadedFileLike {
  originalname: string;
  size?: number;
  buffer?: Buffer;
  path?: string;
}

const TRASH_DIR = '.trash';
const META_SUFFIX = '.meta';
const RECENT_LIMIT = 20;
const RECENT_MAX_DEPTH = 32;
const RECENT_MAX_ENTRIES = 50_000;

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return false;
    throw error;
  }
}

/** Returns "name (n).ext" in `dir` that does not exist yet. */
async function uniquePath(dir: string, fileName: string): Promise<string> {
  let candidate = path.join(dir, fileName);
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let counter = 1;
  while (await pathExists(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter++;
  }
  return candidate;
}

/** Moves a file, falling back to copy + delete when source and target are on different devices. */
async function moveFile(source: string, target: string): Promise<void> {
  try {
    await fs.rename(source, target);
  } catch (error) {
    if (errorCode(error) !== 'EXDEV') throw error;
    await fs.copyFile(source, target);
    await fs.unlink(source);
  }
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly rootPath: string;
  private readonly trashPath: string;

  constructor(private readonly configService: ConfigService) {
    this.rootPath = path.resolve(
      this.configService.get<string>('ROOT_PATH') || './nas-storage',
    );
    this.trashPath = path.join(this.rootPath, TRASH_DIR);
    void fs
      .mkdir(this.trashPath, { recursive: true })
      .catch((error) =>
        this.logger.error(
          `Cannot create storage folders: ${errorMessage(error)}`,
        ),
      );
  }

  /** Resolves a client path inside the storage root. Kept as a method so tests and callers share one rule. */
  private validatePath(userPath: string | undefined): string {
    return resolveInside(this.rootPath, userPath);
  }

  private isInTrash(fullPath: string): boolean {
    return isInside(this.trashPath, fullPath);
  }

  /** Resolves a path for normal file operations, which must not reach into the trash folder. */
  private resolveOutsideTrash(userPath: string | undefined): string {
    const fullPath = this.validatePath(userPath);
    if (this.isInTrash(fullPath)) {
      throw new BadRequestException(
        'Use the Trash view to work with deleted items',
      );
    }
    return fullPath;
  }

  private async toFileInfo(
    fullPath: string,
    name: string,
  ): Promise<FileInfo | null> {
    try {
      const stats = await fs.stat(fullPath);
      return {
        name,
        type: stats.isDirectory() ? 'directory' : 'file',
        size: stats.size,
        createdAt: stats.birthtime,
        updatedAt: stats.mtime,
      };
    } catch {
      // Broken symlinks or files removed while listing are skipped.
      return null;
    }
  }

  async listFiles(userPath: string = ''): Promise<FileInfo[]> {
    const fullPath = this.resolveOutsideTrash(userPath);

    let stats: Stats;
    try {
      stats = await fs.stat(fullPath);
    } catch {
      throw new NotFoundException(`Directory not found: ${userPath || '/'}`);
    }
    if (!stats.isDirectory()) {
      throw new BadRequestException('Path is not a directory');
    }

    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter(
          (dirent) =>
            !(fullPath === this.rootPath && dirent.name === TRASH_DIR),
        )
        .map((dirent) =>
          this.toFileInfo(path.join(fullPath, dirent.name), dirent.name),
        ),
    );
    return files.filter((f): f is FileInfo => f !== null);
  }

  private async readMeta(trashItemPath: string): Promise<string | undefined> {
    try {
      const content = await fs.readFile(
        `${trashItemPath}${META_SUFFIX}`,
        'utf-8',
      );
      const meta = JSON.parse(content) as { originalPath?: unknown };
      return typeof meta.originalPath === 'string'
        ? meta.originalPath
        : undefined;
    } catch {
      return undefined;
    }
  }

  async getTrashFiles(): Promise<FileInfo[]> {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(this.trashPath, { withFileTypes: true });
    } catch {
      return [];
    }

    const files = await Promise.all(
      entries
        .filter((dirent) => !dirent.name.endsWith(META_SUFFIX))
        .map(async (dirent) => {
          const fullPath = path.join(this.trashPath, dirent.name);
          const info = await this.toFileInfo(fullPath, dirent.name);
          if (!info) return null;
          const originalPath = await this.readMeta(fullPath);
          if (originalPath)
            info.originalPath = originalPath.split(path.sep).join('/');
          return info;
        }),
    );
    return files.filter((f): f is FileInfo => f !== null);
  }

  /** Where a trashed item should go back to; falls back to the root when the metadata is missing or unsafe. */
  private async restoreTarget(
    trashItemPath: string,
    fileName: string,
  ): Promise<string> {
    const originalPath = await this.readMeta(trashItemPath);
    if (originalPath) {
      try {
        const target = resolveInside(this.rootPath, originalPath);
        if (!this.isInTrash(target) && target !== this.rootPath) return target;
      } catch {
        // Tampered metadata: ignore and restore to the root instead.
      }
      this.logger.warn(
        `Ignoring unsafe restore path in metadata for ${fileName}`,
      );
    }
    return path.join(this.rootPath, fileName);
  }

  async restoreFile(fileName: string): Promise<void> {
    const safeName = assertSafeName(fileName, 'File name');
    const trashItemPath = path.join(this.trashPath, safeName);
    if (
      !isStrictlyInside(this.trashPath, trashItemPath) ||
      !(await pathExists(trashItemPath))
    ) {
      throw new NotFoundException('File not found in trash');
    }

    const target = await this.restoreTarget(trashItemPath, safeName);
    const targetDir = path.dirname(target);
    await fs.mkdir(targetDir, { recursive: true });
    const finalPath = await uniquePath(targetDir, path.basename(target));

    await fs.rename(trashItemPath, finalPath);
    await fs.rm(`${trashItemPath}${META_SUFFIX}`, { force: true });
  }

  async restoreMultipleFiles(fileNames: string[]): Promise<BulkResult> {
    const result: BulkResult = { succeeded: [], failed: [] };
    for (const fileName of fileNames) {
      try {
        await this.restoreFile(fileName);
        result.succeeded.push(fileName);
      } catch (error) {
        result.failed.push({ name: fileName, reason: errorMessage(error) });
      }
    }
    return result;
  }

  async deleteFile(userPath: string): Promise<void> {
    const fullPath = this.validatePath(userPath);

    if (fullPath === this.rootPath || fullPath === this.trashPath) {
      throw new BadRequestException('This folder cannot be deleted');
    }

    if (!(await pathExists(fullPath))) {
      throw new NotFoundException('File or directory not found');
    }

    if (this.isInTrash(fullPath)) {
      // Items already in Trash are removed for good.
      if (fullPath.endsWith(META_SUFFIX)) {
        throw new BadRequestException(
          'Trash metadata cannot be deleted directly',
        );
      }
      await fs.rm(fullPath, { recursive: true, force: true });
      await fs.rm(`${fullPath}${META_SUFFIX}`, { force: true });
      return;
    }

    // Anything else moves to Trash, with metadata so it can be restored to the same place.
    await fs.mkdir(this.trashPath, { recursive: true });
    const trashItemPath = await uniquePath(
      this.trashPath,
      path.basename(fullPath),
    );
    await fs.rename(fullPath, trashItemPath);
    await fs.writeFile(
      `${trashItemPath}${META_SUFFIX}`,
      JSON.stringify({
        originalPath: toClientRelative(this.rootPath, fullPath),
        deletedAt: new Date().toISOString(),
      }),
    );
  }

  async deleteMultipleFiles(userPaths: string[]): Promise<BulkResult> {
    const result: BulkResult = { succeeded: [], failed: [] };
    for (const userPath of userPaths) {
      try {
        await this.deleteFile(userPath);
        result.succeeded.push(userPath);
      } catch (error) {
        result.failed.push({ name: userPath, reason: errorMessage(error) });
      }
    }
    return result;
  }

  /**
   * The most recently modified files across storage. The walk is bounded in depth and entry count
   * so a very large NAS root cannot stall the request.
   */
  async getRecentFiles(): Promise<FileInfo[]> {
    const newest: FileInfo[] = [];
    let visited = 0;

    const consider = (info: FileInfo) => {
      if (newest.length < RECENT_LIMIT) {
        newest.push(info);
      } else if (info.updatedAt > newest[newest.length - 1].updatedAt) {
        newest[newest.length - 1] = info;
      } else {
        return;
      }
      newest.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    };

    const walk = async (dir: string, depth: number): Promise<void> => {
      if (depth > RECENT_MAX_DEPTH || visited >= RECENT_MAX_ENTRIES) return;
      let entries: Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const dirent of entries) {
        if (visited >= RECENT_MAX_ENTRIES) return;
        visited++;
        if (dir === this.rootPath && dirent.name === TRASH_DIR) continue;
        const fullPath = path.join(dir, dirent.name);
        // Symlinked folders are not followed, which also prevents loops.
        if (dirent.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else if (dirent.isFile()) {
          const info = await this.toFileInfo(fullPath, dirent.name);
          if (info) {
            info.path = toClientRelative(this.rootPath, fullPath);
            consider(info);
          }
        }
      }
    };

    await walk(this.rootPath, 0);
    if (visited >= RECENT_MAX_ENTRIES) {
      this.logger.warn(
        `Recent files scan stopped after ${RECENT_MAX_ENTRIES} entries`,
      );
    }
    return newest;
  }

  /** True when the client path names an existing regular file. */
  async isFile(userPath: string): Promise<boolean> {
    try {
      return (await fs.stat(this.validatePath(userPath))).isFile();
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      return false;
    }
  }

  /**
   * Validates download paths up front (inside storage, not the root, at least one exists),
   * so a download link is only handed out for something that can actually be sent.
   */
  async assertDownloadable(userPaths: string[]): Promise<void> {
    const fullPaths = userPaths.map((p) => this.validatePath(p));
    if (fullPaths.some((p) => p === this.rootPath)) {
      throw new BadRequestException(
        'Select files or folders inside storage to download',
      );
    }
    const found = await Promise.all(fullPaths.map((p) => pathExists(p)));
    if (!found.some(Boolean)) {
      throw new NotFoundException(
        userPaths.length === 1
          ? 'File not found'
          : 'None of the selected items exist',
      );
    }
  }

  async downloadFile(
    userPath: string,
  ): Promise<{ stream: StreamableFile; fileName: string; size: number }> {
    const fullPath = this.validatePath(userPath);

    let stats: Stats;
    try {
      stats = await fs.stat(fullPath);
    } catch {
      throw new NotFoundException('File not found');
    }
    if (!stats.isFile()) {
      throw new BadRequestException('Path is not a file');
    }

    return {
      stream: new StreamableFile(createReadStream(fullPath)),
      fileName: path.basename(fullPath),
      size: stats.size,
    };
  }

  async downloadMultipleFiles(
    userPaths: string[],
  ): Promise<{ stream: archiver.Archiver; fileName: string }> {
    // Validate everything before streaming starts, so bad input gets a proper 400 instead of a broken zip.
    const fullPaths = userPaths.map((p) => this.validatePath(p));
    if (fullPaths.some((p) => p === this.rootPath)) {
      throw new BadRequestException(
        'Select files or folders inside storage to download',
      );
    }

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('warning', (err) =>
      this.logger.warn(`Archive warning: ${err.message}`),
    );
    archive.on('error', (err) =>
      this.logger.error(`Archive error: ${err.message}`),
    );

    const usedNames = new Set<string>();
    const entryName = (base: string) => {
      let name = base;
      let counter = 1;
      const ext = path.extname(base);
      const stem = path.basename(base, ext);
      while (usedNames.has(name)) name = `${stem} (${counter++})${ext}`;
      usedNames.add(name);
      return name;
    };

    let added = 0;
    for (const fullPath of fullPaths) {
      let stats: Stats;
      try {
        stats = await fs.stat(fullPath);
      } catch {
        this.logger.warn(
          `Skipping missing download path ${toClientRelative(this.rootPath, fullPath)}`,
        );
        continue;
      }
      const name = entryName(path.basename(fullPath));
      if (stats.isDirectory()) archive.directory(fullPath, name);
      else archive.file(fullPath, { name });
      added++;
    }

    if (added === 0) {
      archive.abort();
      throw new NotFoundException('None of the selected items exist');
    }

    void archive.finalize();
    return { stream: archive, fileName: `download_${Date.now()}.zip` };
  }

  async createDirectory(userPath: string, folderName: string): Promise<void> {
    const parent = this.resolveOutsideTrash(userPath);
    const name = assertSafeName(folderName, 'Folder name');
    const fullPath = path.join(parent, name);

    try {
      await fs.mkdir(fullPath);
    } catch (error) {
      const code = errorCode(error);
      if (code === 'EEXIST')
        throw new ConflictException('An item with this name already exists');
      if (code === 'ENOENT')
        throw new NotFoundException('Parent folder not found');
      throw error;
    }
  }

  async renameFile(userPath: string, newName: string): Promise<void> {
    const fullPath = this.resolveOutsideTrash(userPath);
    if (fullPath === this.rootPath) {
      throw new BadRequestException('The storage root cannot be renamed');
    }
    const name = assertSafeName(newName, 'New name');
    const target = path.join(path.dirname(fullPath), name);
    if (target === fullPath) return;

    if (!(await pathExists(fullPath))) {
      throw new NotFoundException('File or directory not found');
    }
    // fs.rename silently overwrites files on POSIX, so check first. A case-only rename is allowed.
    const caseOnly = target.toLowerCase() === fullPath.toLowerCase();
    if (!caseOnly && (await pathExists(target))) {
      throw new ConflictException('An item with this name already exists');
    }
    if (fullPath === this.trashPath || target === this.trashPath) {
      throw new BadRequestException('This name is reserved');
    }

    await fs.rename(fullPath, target);
  }

  async uploadFile(
    file: UploadedFileLike | undefined,
    userPath: string,
  ): Promise<{ name: string }> {
    if (!file) {
      throw new BadRequestException('No file was uploaded');
    }

    try {
      const targetDir = this.resolveOutsideTrash(userPath);
      let dirStats: Stats;
      try {
        dirStats = await fs.stat(targetDir);
      } catch {
        throw new NotFoundException('Upload folder not found');
      }
      if (!dirStats.isDirectory()) {
        throw new BadRequestException('Upload target is not a folder');
      }

      // Multer decodes multipart file names as latin1; browsers send UTF-8 (e.g. Korean names).
      const decoded = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const name = assertSafeName(
        path.basename(decoded.replace(/\\/g, '/')),
        'File name',
      );
      if (targetDir === this.rootPath && name === TRASH_DIR) {
        throw new BadRequestException('This name is reserved');
      }

      const finalPath = await uniquePath(targetDir, name);
      if (file.path) {
        await moveFile(file.path, finalPath);
      } else if (file.buffer) {
        await fs.writeFile(finalPath, file.buffer, { flag: 'wx' });
      } else {
        throw new BadRequestException('Uploaded file is empty');
      }
      return { name: path.basename(finalPath) };
    } finally {
      // Never leave Multer's temporary file behind, even when validation fails.
      if (file.path) await fs.rm(file.path, { force: true });
    }
  }
}
