/**
 * P035-T003 unit tests: path normalization.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict`.
 * Run with:
 *   node --test tests/unit/path-normalize.test.ts tests/unit/repo-root.test.ts
 *
 * Real-filesystem cases run on POSIX temp dirs. Windows behaviour is
 * tested two ways: pure string logic through `node:path/win32`, and
 * filesystem behaviour through the injectable `PathFs` seam (a literal
 * Windows path cannot be `realpath()`-ed on this Linux VM — the fs
 * half of Windows is WINDOWS_NOT_TESTED, see the T003 receipt).
 * The VM runs as root, where `chmod 000` does not deny access, so
 * permission-denied mapping is verified through the `fs` seam, not chmod.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getRelativePath,
  isSameDirectory,
  isWithinDirectory,
  makeCwdKey,
  resolveCwd,
  resolveDisplayPath,
  statusForFsError,
} from '../../src/core/path-normalize.ts';
import type { PathFs } from '../../src/core/path-normalize.ts';

function tmpRoot(t: { after: (fn: () => void) => void }): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'runscope-t003-pn-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function codedError(code: string): NodeJS.ErrnoException {
  const error = new Error(`${code}: synthetic`) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

// ---------------------------------------------------------------------------
// resolveCwd: real filesystem (POSIX)
// ---------------------------------------------------------------------------

test('resolveCwd: absolute existing directory resolves, key equals path (POSIX, case-sensitive)', (t) => {
  const root = tmpRoot(t);
  const sub = join(root, 'App', 'Web');
  mkdirSync(sub, { recursive: true });
  const out = resolveCwd(sub);
  assert.equal(out.cwd_status, 'resolved');
  assert.equal(out.cwd, sub);
  // F-11: on a win32 host the key is case-folded (the display path is
  // not); on POSIX the key equals the path exactly.
  assert.equal(out.cwd_key, process.platform === 'win32' ? sub.toLowerCase() : sub);
});

test('resolveCwd: relative path resolves against baseDir; "." resolves to baseDir', (t) => {
  const root = tmpRoot(t);
  mkdirSync(join(root, 'sub'), { recursive: true });
  assert.equal(resolveCwd('sub', { baseDir: root }).cwd, join(root, 'sub'));
  assert.equal(resolveCwd('.', { baseDir: root }).cwd, root);
  assert.equal(resolveCwd('sub/../sub', { baseDir: root }).cwd, join(root, 'sub'));
  assert.equal(resolveCwd('sub', { baseDir: root }).cwd_status, 'resolved');
});

test('resolveCwd: symlink to a directory resolves to its real target', (t) => {
  const root = tmpRoot(t);
  const real = join(root, 'real');
  mkdirSync(join(real, 'deep'), { recursive: true });
  const link = join(root, 'link');
  try {
    symlinkSync(real, link);
  } catch (error) {
    // Windows without Developer Mode / elevation cannot create symlinks
    // (EPERM). The whole test — including the symlink-loop half below —
    // needs that privilege, so skip it there instead of failing.
    if ((error as NodeJS.ErrnoException).code === 'EPERM' || (error as NodeJS.ErrnoException).code === 'EACCES') {
      t.skip('creating symlinks needs a privilege this host does not grant');
      return;
    }
    throw error;
  }
  const out = resolveCwd(join(link, 'deep'));
  assert.equal(out.cwd_status, 'resolved');
  assert.equal(out.cwd, join(real, 'deep'));
  // A symlink loop must not hang or guess: ELOOP maps to invalid.
  const loopA = join(root, 'loopA');
  const loopB = join(root, 'loopB');
  symlinkSync(loopB, loopA);
  symlinkSync(loopA, loopB);
  assert.deepEqual(resolveCwd(loopA), {
    cwd: null,
    cwd_key: null,
    cwd_status: 'invalid',
  });
});

test('resolveCwd: missing path returns null + missing, never a guessed path', (t) => {
  const root = tmpRoot(t);
  assert.deepEqual(resolveCwd(join(root, 'does-not-exist')), {
    cwd: null,
    cwd_key: null,
    cwd_status: 'missing',
  });
  // Missing parent segment is missing too, not invalid.
  assert.equal(resolveCwd(join(root, 'nope', 'deeper')).cwd_status, 'missing');
});

test('resolveCwd: existing file is invalid (a file is never a cwd)', (t) => {
  const root = tmpRoot(t);
  const file = join(root, 'file.txt');
  writeFileSync(file, 'x');
  assert.deepEqual(resolveCwd(file), {
    cwd: null,
    cwd_key: null,
    cwd_status: 'invalid',
  });
});

test('resolveCwd: empty / NUL / non-string input is invalid', () => {
  for (const bad of ['', 'a\0b', null, undefined, 42, {}]) {
    assert.deepEqual(resolveCwd(bad), {
      cwd: null,
      cwd_key: null,
      cwd_status: 'invalid',
    });
  }
});

// ---------------------------------------------------------------------------
// resolveCwd: error mapping through the injected fs seam
// ---------------------------------------------------------------------------

test('statusForFsError: ENOENT/ENOTDIR -> missing, EACCES/EPERM -> denied, rest -> invalid', () => {
  assert.equal(statusForFsError(codedError('ENOENT')), 'missing');
  assert.equal(statusForFsError(codedError('ENOTDIR')), 'missing');
  assert.equal(statusForFsError(codedError('EACCES')), 'denied');
  assert.equal(statusForFsError(codedError('EPERM')), 'denied');
  assert.equal(statusForFsError(codedError('ELOOP')), 'invalid');
  assert.equal(statusForFsError(codedError('EINVAL')), 'invalid');
  assert.equal(statusForFsError(codedError('ENAMETOOLONG')), 'invalid');
  assert.equal(statusForFsError(new Error('no code')), 'invalid');
  assert.equal(statusForFsError(null), 'invalid');
});

test('resolveCwd (fake fs): denied / missing / invalid surface as null + status', () => {
  const deniedFs: PathFs = {
    realpathSync: () => { throw codedError('EACCES'); },
    statSync: () => { throw codedError('EACCES'); },
  };
  assert.deepEqual(resolveCwd('/work/x', { fs: deniedFs }), {
    cwd: null, cwd_key: null, cwd_status: 'denied',
  });
  const loopFs: PathFs = {
    realpathSync: () => { throw codedError('ELOOP'); },
    statSync: () => { throw codedError('ELOOP'); },
  };
  assert.equal(resolveCwd('/work/x', { fs: loopFs }).cwd_status, 'invalid');
  const notDirFs: PathFs = {
    realpathSync: (p) => p,
    statSync: () => ({ isDirectory: () => false }) as never,
  };
  assert.equal(resolveCwd('/work/file', { fs: notDirFs }).cwd_status, 'invalid');
});

// ---------------------------------------------------------------------------
// Pure Windows logic (win32 path flavour, no host fs)
// ---------------------------------------------------------------------------

test('makeCwdKey: POSIX keeps case; Windows folds case, drive letter and trailing separator', () => {
  assert.equal(makeCwdKey('/Work/Repo', 'posix'), '/Work/Repo');
  assert.notEqual(makeCwdKey('/Work/Repo', 'posix'), makeCwdKey('/work/repo', 'posix'));
  assert.equal(makeCwdKey('C:\\Work\\Repo', 'win32'), 'c:\\work\\repo');
  assert.equal(makeCwdKey('C:\\Work\\Repo\\', 'win32'), 'c:\\work\\repo');
  assert.equal(makeCwdKey('c:/Work/Repo', 'win32'), 'c:\\work\\repo');
  // Roots keep their separator.
  assert.equal(makeCwdKey('C:\\', 'win32'), 'c:\\');
  assert.equal(makeCwdKey('/', 'posix'), '/');
});

test('makeCwdKey: Windows extended-path prefix and UNC share fold to the same key', () => {
  assert.equal(makeCwdKey('\\\\?\\C:\\Work\\Repo', 'win32'), 'c:\\work\\repo');
  assert.equal(makeCwdKey('\\\\?\\UNC\\Server\\Share\\Proj', 'win32'), '\\\\server\\share\\proj');
  assert.equal(makeCwdKey('\\\\SERVER\\Share\\Proj', 'win32'), '\\\\server\\share\\proj');
  assert.equal(makeCwdKey('\\\\server\\share\\proj\\', 'win32'), '\\\\server\\share\\proj');
});

test('resolveDisplayPath: UNC absolute path normalizes; relative Windows path needs a win32 baseDir', () => {
  assert.equal(
    resolveDisplayPath('\\\\server\\share\\proj\\sub', { platform: 'win32' }),
    '\\\\server\\share\\proj\\sub',
  );
  assert.equal(
    resolveDisplayPath('proj\\sub', { platform: 'win32', baseDir: 'C:\\work' }),
    'C:\\work\\proj\\sub',
  );
  // Relative Windows path with no baseDir: on a win32 host it resolves
  // against process.cwd(); on a POSIX host there is nothing to resolve
  // against without guessing -> null (invalid at the resolveCwd level).
  if (process.platform === 'win32') {
    assert.equal(
      resolveDisplayPath('proj\\sub', { platform: 'win32' }),
      join(process.cwd(), 'proj', 'sub'),
    );
    assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'missing');
  } else {
    assert.equal(resolveDisplayPath('proj\\sub', { platform: 'win32' }), null);
    assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'invalid');
  }
  assert.equal(resolveDisplayPath('', { platform: 'win32' }), null);
  assert.equal(resolveDisplayPath('C:\\a\0b', { platform: 'win32' }), null);
});

// ---------------------------------------------------------------------------
// Containment: path.relative(), never string prefixes
// ---------------------------------------------------------------------------

test('isWithinDirectory: POSIX child/same true, sibling/parent/prefix-trap false', () => {
  assert.equal(isWithinDirectory('/work/monorepo/apps/web', '/work/monorepo', 'posix'), true);
  assert.equal(isWithinDirectory('/work/monorepo', '/work/monorepo', 'posix'), true);
  assert.equal(isWithinDirectory('/work/monorepo', '/work/monorepo/apps/web', 'posix'), false);
  assert.equal(isWithinDirectory('/work/other', '/work/monorepo', 'posix'), false);
  // The classic string-prefix trap: /work/monorepo2 shares a prefix but
  // is NOT inside /work/monorepo.
  assert.equal(isWithinDirectory('/work/monorepo2', '/work/monorepo', 'posix'), false);
  assert.equal(isWithinDirectory('/work/monorepo-evil', '/work/monorepo', 'posix'), false);
  assert.equal(isWithinDirectory('/work/monorepo2/x', '/work/monorepo', 'posix'), false);
});

test('isWithinDirectory: Windows is case-insensitive; cross-drive and cross-share are outside', () => {
  assert.equal(isWithinDirectory('C:\\Work\\Repo\\apps', 'c:\\work\\repo', 'win32'), true);
  assert.equal(isWithinDirectory('C:\\Work\\Repo2', 'C:\\Work\\Repo', 'win32'), false);
  assert.equal(isWithinDirectory('D:\\Work\\Repo', 'C:\\Work\\Repo', 'win32'), false);
  assert.equal(
    isWithinDirectory('\\\\server\\share\\proj\\sub', '\\\\SERVER\\Share\\Proj', 'win32'),
    true,
  );
  assert.equal(
    isWithinDirectory('\\\\server\\other\\proj', '\\\\server\\share\\proj', 'win32'),
    false,
  );
  assert.equal(
    isWithinDirectory('\\\\server\\share\\proj2', '\\\\server\\share\\proj', 'win32'),
    false,
  );
});

test('getRelativePath: "" for same dir, relative for descendant, null outside / cross-drive', () => {
  assert.equal(getRelativePath('/a/b', '/a/b', 'posix'), '');
  assert.equal(getRelativePath('/a/b', '/a/b/c/d', 'posix'), 'c/d');
  assert.equal(getRelativePath('/a/b', '/a/c', 'posix'), null);
  assert.equal(getRelativePath('/a/b', '/a/b2', 'posix'), null);
  assert.equal(getRelativePath('C:\\a', 'D:\\b', 'win32'), null);
  assert.equal(getRelativePath('C:\\a', 'C:\\a\\b', 'win32'), 'b');
});

test('isSameDirectory: POSIX case-sensitive, Windows case-insensitive', () => {
  assert.equal(isSameDirectory('/Work/Repo', '/work/repo', 'posix'), false);
  assert.equal(isSameDirectory('/Work/Repo', '/Work/Repo', 'posix'), true);
  assert.equal(isSameDirectory('C:\\Work\\Repo', 'c:\\work\\repo', 'win32'), true);
  assert.equal(isSameDirectory('C:\\Work\\Repo', 'C:\\Work\\Other', 'win32'), false);
});
