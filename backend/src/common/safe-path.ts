import { BadRequestException } from '@nestjs/common';
import * as path from 'path';

/** Windows reserved device names; refusing them keeps the storage portable across OSes. */
const RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`),
]);

// eslint-disable-next-line no-control-regex
const INVALID_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/;

export const MAX_NAME_LENGTH = 255;

/** True when `target` is `root` itself or somewhere below it. Both must be absolute, resolved paths. */
export function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  if (relative === '') return true;
  if (path.isAbsolute(relative)) return false; // e.g. another drive on Windows
  // Only a leading ".." *segment* means "outside"; names like "..foo" are ordinary folders.
  return relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

/** True when `target` is strictly below `root` (not `root` itself). */
export function isStrictlyInside(root: string, target: string): boolean {
  return isInside(root, target) && path.relative(root, target) !== '';
}

/**
 * Resolves a client-supplied path (e.g. "/photos/2024") against `root`.
 * Throws when the result would escape `root`, so callers never touch files outside storage.
 */
export function resolveInside(
  root: string,
  userPath: string | undefined | null,
): string {
  const raw = userPath ?? '';
  if (typeof raw !== 'string' || raw.includes('\0')) {
    throw new BadRequestException('Invalid path');
  }
  // Treat every client path as relative to the root, whichever separator it uses.
  const relative = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(root, ...relative.split('/').filter(Boolean));
  if (!isInside(root, resolved)) {
    throw new BadRequestException(
      'Access denied: path is outside the storage root',
    );
  }
  return resolved;
}

/**
 * Validates a single file or folder name (no separators, not "." or "..", no reserved names).
 * Returns the trimmed name.
 */
export function assertSafeName(name: unknown, label = 'Name'): string {
  if (typeof name !== 'string') {
    throw new BadRequestException(`${label} is required`);
  }
  const trimmed = name.trim();
  if (!trimmed) throw new BadRequestException(`${label} is required`);
  if (trimmed === '.' || trimmed === '..') {
    throw new BadRequestException(`${label} is reserved`);
  }
  if (INVALID_NAME_CHARS.test(trimmed)) {
    throw new BadRequestException(
      `${label} cannot contain \\ / : * ? " < > | or control characters`,
    );
  }
  if (Buffer.byteLength(trimmed, 'utf8') > MAX_NAME_LENGTH) {
    throw new BadRequestException(`${label} is too long`);
  }
  const base = trimmed.split('.')[0].toUpperCase();
  if (RESERVED_NAMES.has(base)) {
    throw new BadRequestException(`${label} uses a reserved system name`);
  }
  if (/[. ]$/.test(trimmed)) {
    throw new BadRequestException(`${label} cannot end with a dot or a space`);
  }
  return trimmed;
}

/** Converts an absolute path below `root` into the client form "a/b/c" (forward slashes, no leading slash). */
export function toClientRelative(root: string, target: string): string {
  return path.relative(root, target).split(path.sep).join('/');
}
