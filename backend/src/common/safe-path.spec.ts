import { BadRequestException } from '@nestjs/common';
import * as path from 'path';
import {
  assertSafeName,
  isInside,
  resolveInside,
  toClientRelative,
} from './safe-path';

describe('safe-path', () => {
  const root = path.resolve('/srv/nas');

  describe('resolveInside', () => {
    it.each([
      ['/', root],
      ['', root],
      ['/photos/2024', path.join(root, 'photos', '2024')],
      ['photos\\2024', path.join(root, 'photos', '2024')],
      ['/photos/../docs', path.join(root, 'docs')],
    ])('resolves %p inside the root', (input, expected) => {
      expect(resolveInside(root, input)).toBe(expected);
    });

    it.each([
      '../etc/passwd',
      '/../../etc',
      'photos/../../outside',
      '..\\..\\windows',
    ])('rejects %p which escapes the root', (input) => {
      expect(() => resolveInside(root, input)).toThrow(BadRequestException);
    });

    it('rejects a sibling folder that only shares the root prefix', () => {
      // "/srv/nas-evil" starts with "/srv/nas" as a string but is outside it.
      expect(isInside(root, path.resolve('/srv/nas-evil/file'))).toBe(false);
    });

    it.each(['/..foo', '..foo/bar', '/docs/...', '/a/..b/c', '/.. spaced'])(
      'accepts %p, a name that only starts with dots',
      (input) => {
        const resolved = resolveInside(root, input);
        expect(isInside(root, resolved)).toBe(true);
        expect(path.relative(root, resolved)).not.toBe('..');
      },
    );

    it('still rejects ".." as a whole segment next to dotted names', () => {
      expect(() => resolveInside(root, '..foo/../../etc')).toThrow(
        BadRequestException,
      );
      expect(() => resolveInside(root, '/..')).toThrow(BadRequestException);
    });

    it('rejects NUL bytes', () => {
      expect(() => resolveInside(root, 'a\0b')).toThrow(BadRequestException);
    });
  });

  describe('assertSafeName', () => {
    it.each(['report.pdf', '사진 2024.jpg', 'a b (1).txt', '.hidden'])(
      'accepts %p',
      (name) => {
        expect(assertSafeName(name)).toBe(name);
      },
    );

    it('trims surrounding spaces', () => {
      expect(assertSafeName('  notes.txt ')).toBe('notes.txt');
    });

    it.each([
      '',
      '   ',
      '.',
      '..',
      'a/b',
      'a\\b',
      'what?',
      'CON',
      'com1.txt',
      'name.',
      'x'.repeat(256),
    ])('rejects %p', (name) => {
      expect(() => assertSafeName(name)).toThrow(BadRequestException);
    });

    it('rejects non-strings', () => {
      expect(() => assertSafeName(undefined)).toThrow(BadRequestException);
    });
  });

  it('formats client paths with forward slashes', () => {
    expect(toClientRelative(root, path.join(root, 'a', 'b.txt'))).toBe(
      'a/b.txt',
    );
  });
});
