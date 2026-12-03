/**
 * P035 RunScope — absolute path normalization (T003).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.2, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T003). Consumes only the frozen contract in `./types.ts`
 * (`CwdStatus`); it does not modify it.
 *
 * Contract:
 * - Relative inputs are resolved with `path.resolve()` against `baseDir`
 *   (default: the host `process.cwd()`).
 * - Paths that exist are canonicalized with `fs.realpath()` so symlinks
 *   resolve to their target. Paths that do not exist, cannot be read, or
 *   fail to resolve return `cwd: null` plus a `cwd_status` — the path is
 *   never guessed.
 * - The comparison key (`cwd_key`) is case-folded on Windows and
 *   case-sensitive on POSIX. The display path (`cwd`) keeps the original
 *   (canonical) casing.
 * - Directory containment is decided with the platform `path.relative()`,
 *   never with string-prefix checks.
 *
 * Platform notes:
 * - All functions take an explicit `platform` (`'posix' | 'win32'`) and
 *   default to the host platform. Pure string logic (key, containment,
 *   UNC handling) is fully testable for Windows on a POSIX host via
 *   `node:path/win32`. The `fs` calls in `resolveCwd` run against the
 *   host filesystem: on this Linux VM a literal Windows path cannot be
 *   `realpath()`-ed, so Windows *filesystem* behaviour is marked
 *   WINDOWS_NOT_TESTED (see KNOWN_LIMITATIONS in the T003 receipt);
 *   Windows key/containment logic is tested with an injected fake fs.
 * - `resolveCwd` accepts an injectable minimal `fs` seam (`PathFs`) so
 *   error mapping (ENOENT/EACCES/ELOOP/...) is testable deterministically.
 *   The VM runs as root, where `chmod 000` does not deny access, so
 *   permission-denied behaviour is verified through that seam, not chmod.
 * - Cross-platform relative resolution needs an explicit `baseDir`: a
 *   relative Windows path cannot be resolved against a POSIX host cwd.
 *   That input returns `invalid` instead of a guessed absolute path.
 */

import { realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import * as posixPath from 'node:path/posix';
import * as win32Path from 'node:path/win32';
import type { CwdStatus } from './types.ts';

/** Platforms RunScope normalizes for. `'win32'` covers Windows + UNC. */
export type PathPlatform = 'posix' | 'win32';

/** Minimal synchronous `fs` surface `resolveCwd` needs (injectable for tests). */
export interface PathFs {
  realpathSync: (path: string) => string;
  statSync: (path: string) => Stats;
}

/** Host default: the real `node:fs` functions. */
export const defaultPathFs: PathFs = { realpathSync, statSync };

/** Host platform, as RunScope sees it. */
export function detectPlatform(): PathPlatform {
  return process.platform === 'win32' ? 'win32' : 'posix';
}

/** The `node:path` flavour for a platform (pure string operations). */
export function pathModule(
  platform: PathPlatform,
): typeof posixPath | typeof win32Path {
  return platform === 'win32' ? win32Path : posixPath;
}

/**
 * Result of resolving one `cwd` candidate. Exactly one of the two shapes
 * below: either a canonical absolute path + key (`resolved`), or
 * `cwd: null` / `cwd_key: null` plus the reason in `cwd_status`.
 */
export interface NormalizedCwd {
  cwd: string | null;
  cwd_key: string | null;
  cwd_status: CwdStatus;
}

export interface ResolveCwdOptions {
  /** Directory relative inputs resolve against (default: host `process.cwd()`). */
  baseDir?: string;
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** `fs` seam (default: real `node:fs`). Tests inject errors here. */
  fs?: PathFs;
}

/**
 * Pure step: turn `input` into an absolute, normalized display path.
 * Returns `null` when the input cannot be made absolute without guessing:
 * empty / NUL-containing / non-string input, or a relative path on a
 * foreign platform with no explicit `baseDir`. No filesystem access.
 */
export function resolveDisplayPath(
  input: unknown,
  options: ResolveCwdOptions = {},
): string | null {
  const platform = options.platform ?? detectPlatform();
  if (typeof input !== 'string') return null;
  if (input.length === 0) return null;
  if (input.includes('\0')) return null;
  const pm = pathModule(platform);
  if (!pm.isAbsolute(input)) {
    // A relative path needs a base directory on the SAME platform.
    if (options.baseDir === undefined && platform !== detectPlatform()) {
      return null;
    }
    const baseDir = options.baseDir ?? process.cwd();
    if (!pm.isAbsolute(baseDir)) return null;
    return pm.resolve(baseDir, input);
  }
  return pm.normalize(input);
}

/**
 * Comparison key for a canonical absolute path: case-folded on Windows,
 * case-sensitive on POSIX. Also strips a `\\?\` extended-path prefix
 * (and `\\?\UNC\` → `\\`) so the same location keys identically with and
 * without the prefix, and drops a trailing separator except on a root.
 * The display path is never lowercased — only the key is.
 */
export function makeCwdKey(
  displayPath: string,
  platform: PathPlatform = detectPlatform(),
): string {
  const pm = pathModule(platform);
  let normalized = pm.normalize(displayPath);
  if (platform === 'win32') {
    if (normalized.startsWith('\\\\?\\UNC\\')) {
      normalized = '\\\\' + normalized.slice('\\\\?\\UNC\\'.length);
    } else if (normalized.startsWith('\\\\?\\')) {
      normalized = normalized.slice('\\\\?\\'.length);
    }
    normalized = normalized.toLowerCase();
    const root = pm.parse(normalized).root;
    if (normalized.length > root.length && normalized.endsWith('\\')) {
      normalized = normalized.slice(0, -1);
    }
    return normalized;
  }
  const root = pm.parse(normalized).root;
  if (normalized.length > root.length && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/** Map a filesystem error to the frozen `CwdStatus` vocabulary. */
export function statusForFsError(error: unknown): CwdStatus {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT' || code === 'ENOTDIR') return 'missing';
  if (code === 'EACCES' || code === 'EPERM') return 'denied';
  // ELOOP (symlink loop), EINVAL, ENAMETOOLONG and anything else: the
  // path cannot be resolved to a directory — never guess one.
  return 'invalid';
}

/**
 * Full resolution for one `cwd` candidate (PROJECT_BOOK §3.2):
 * `path.resolve()` → `fs.realpath()` (symlinks) → directory check.
 * On any failure returns `{ cwd: null, cwd_key: null, cwd_status }`.
 * A path that exists but is not a directory is `invalid`: a file is
 * never a working directory.
 */
export function resolveCwd(
  input: unknown,
  options: ResolveCwdOptions = {},
): NormalizedCwd {
  const platform = options.platform ?? detectPlatform();
  const fsImpl = options.fs ?? defaultPathFs;
  const absolute = resolveDisplayPath(input, { ...options, platform });
  if (absolute === null) {
    return { cwd: null, cwd_key: null, cwd_status: 'invalid' };
  }
  let canonical: string;
  try {
    canonical = fsImpl.realpathSync(absolute);
  } catch (error) {
    return { cwd: null, cwd_key: null, cwd_status: statusForFsError(error) };
  }
  try {
    if (!fsImpl.statSync(canonical).isDirectory()) {
      return { cwd: null, cwd_key: null, cwd_status: 'invalid' };
    }
  } catch (error) {
    return { cwd: null, cwd_key: null, cwd_status: statusForFsError(error) };
  }
  return {
    cwd: canonical,
    cwd_key: makeCwdKey(canonical, platform),
    cwd_status: 'resolved',
  };
}

/**
 * Relative path of `to` from `from` on `platform`, or `null` when `to`
 * is not inside (or equal to) `from`. `''` means the same directory.
 * Different Windows drives / UNC shares have no relative path → `null`.
 * This is the ONLY containment primitive: never use string prefixes.
 */
export function getRelativePath(
  from: string,
  to: string,
  platform: PathPlatform = detectPlatform(),
): string | null {
  const pm = pathModule(platform);
  const rel = pm.relative(from, to);
  if (rel === '') return '';
  if (rel === '..' || rel.startsWith(`..${pm.sep}`)) return null;
  if (pm.isAbsolute(rel)) return null;
  return rel;
}

/**
 * True when `candidate` is `ancestor` itself or a directory below it,
 * decided via `path.relative()` on `platform`. `candidate` and `ancestor`
 * must be absolute paths (as produced by `resolveCwd`); relative inputs
 * are compared after `path.normalize()` only and are not resolved
 * against a cwd.
 */
export function isWithinDirectory(
  candidate: string,
  ancestor: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  return getRelativePath(ancestor, candidate, platform) !== null;
}

/**
 * True when two absolute paths name the same directory under the
 * platform's comparison rules (case-insensitive on Windows).
 * Compares `cwd_key`s; the display paths themselves are untouched.
 */
export function isSameDirectory(
  a: string,
  b: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  return makeCwdKey(a, platform) === makeCwdKey(b, platform);
}
