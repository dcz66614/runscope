/**
 * P035 RunScope — nearest Git worktree root detection (T003).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.3, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T003). Consumes only the frozen contract in `./types.ts`
 * (`RepoRootStatus`); it does not modify it. No shell is ever spawned
 * here — `git rev-parse --show-toplevel` is the *test* oracle only.
 *
 * Contract:
 * - Walk upward from `cwd` looking for a `.git` directory or `.git` file
 *   (worktree / submodule pointer, `gitdir: <path>`), and return the
 *   nearest worktree root. At most `MAX_PARENT_LEVELS` (64) parent
 *   directories are examined.
 * - `.git` directory: accepted only if it contains a readable `HEAD`
 *   file (every real repository has one; an empty `.git` is a broken
 *   marker, not a root). `.git` file: the `gitdir:` target must exist
 *   and be a directory (relative targets resolve against the directory
 *   holding the `.git` file); a malformed pointer or a missing target
 *   is a broken worktree, not a licence to fall through to an outer repo.
 * - `GIT_DIR` / `GIT_WORK_TREE` set and non-empty → `unavailable`: the
 *   caller’s environment overrides the worktree location, so no root
 *   can be derived from `cwd` alone.
 * - Bare repository (a directory that itself looks like a git dir:
 *   readable `HEAD` + `objects/` + `refs/`, no `.git`) → `unavailable`:
 *   a bare repo has no worktree, so `cwd` must never be reported as
 *   its root.
 * - Unreadable directory, broken pointer, depth limit, or a relative /
 *   unresolved `cwd` → `repo_root: null` with the reason in `reason`.
 *   The reason is diagnostic (for logs only) and is never persisted;
 *   the event carries only `repo_root` + `repo_root_status`.
 * - `timed_out` is produced only when the caller passes `timeoutMs`
 *   and the walk exceeds it (checked before each level). The walk is
 *   bounded by the 64-level cap, so callers that pass no budget simply
 *   never time out.
 *
 * Testability: `findRepoRoot` takes an injectable minimal `fs` seam
 * (`RepoRootFs`) and an explicit `platform` + `env`, so Windows/UNC
 * walks and permission errors are testable on a POSIX host with a fake
 * filesystem. Real Windows filesystem behaviour is WINDOWS_NOT_TESTED
 * on this VM (see the T003 receipt).
 */

import { lstatSync, readFileSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import type { RepoRootStatus } from './types.ts';
import { detectPlatform, pathModule } from './path-normalize.ts';
import type { PathPlatform } from './path-normalize.ts';

/** Maximum parent directories examined above `cwd` (PROJECT_BOOK §3.3). */
export const MAX_PARENT_LEVELS = 64;

/** Minimal synchronous `fs` surface `findRepoRoot` needs (injectable for tests). */
export interface RepoRootFs {
  lstatSync: (path: string) => Stats;
  statSync: (path: string) => Stats;
  readFileSync: (path: string, encoding: 'utf8') => string;
}

/** Host default: the real `node:fs` functions. */
export const defaultRepoRootFs: RepoRootFs = {
  lstatSync,
  statSync,
  readFileSync,
};

export interface RepoRootResult {
  repo_root: string | null;
  repo_root_status: RepoRootStatus;
  /** Human-readable reason for the status; logs only, never persisted. */
  reason: string;
}

export interface FindRepoRootOptions {
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** Environment to check for overrides (default: `process.env`). */
  env?: NodeJS.ProcessEnv;
  /** Parent levels to examine (default: `MAX_PARENT_LEVELS` = 64). */
  maxParentLevels?: number;
  /** Optional wall-clock budget in ms; exceeding it yields `timed_out`. */
  timeoutMs?: number;
  /** `fs` seam (default: real `node:fs`). Tests inject a fake fs here. */
  fs?: RepoRootFs;
}

/**
 * Parse a `.git` file's content. Returns the `gitdir:` target (trimmed),
 * or `null` when the first line is not a `gitdir:` pointer.
 */
export function parseGitDirFile(content: string): string | null {
  const firstLine = content.split('\n', 1)[0] ?? '';
  const match = /^gitdir:[ \t]*(.+?)[ \t]*\r?$/.exec(firstLine);
  if (match?.[1] === undefined) return null;
  const target = match[1].trim();
  return target === '' ? null : target;
}

/** True when a `HEAD` file's content looks like a real git HEAD. */
export function isBareHeadContent(content: string): boolean {
  const line = content.trim();
  return (
    /^ref:[ \t]+\S+$/.test(line) || /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(line)
  );
}

function fsErrorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

/**
 * Locate the nearest Git worktree root at or above `cwd`.
 * `cwd` must be the canonical absolute path produced by `resolveCwd`;
 * a null / relative `cwd` yields `unavailable`, never a guessed root.
 */
export function findRepoRoot(
  cwd: string | null,
  options: FindRepoRootOptions = {},
): RepoRootResult {
  const platform = options.platform ?? detectPlatform();
  const env = options.env ?? process.env;
  const maxParentLevels = options.maxParentLevels ?? MAX_PARENT_LEVELS;
  const fsImpl = options.fs ?? defaultRepoRootFs;
  const deadline =
    options.timeoutMs === undefined
      ? null
      : Date.now() + options.timeoutMs;

  // Environment overrides relocate the git dir / work tree away from
  // `cwd`; no root can be derived from `cwd` alone. Empty values count
  // as unset (git ignores them the same way).
  if (
    (typeof env['GIT_DIR'] === 'string' && env['GIT_DIR'] !== '') ||
    (typeof env['GIT_WORK_TREE'] === 'string' && env['GIT_WORK_TREE'] !== '')
  ) {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason:
        'GIT_DIR/GIT_WORK_TREE override present; worktree root cannot be derived from cwd',
    };
  }

  if (cwd === null || cwd === '') {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason: 'cwd is unresolved (null); repo root cannot be determined',
    };
  }
  const pm = pathModule(platform);
  if (!pm.isAbsolute(cwd)) {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason: 'cwd is not an absolute path; repo root cannot be determined',
    };
  }

  let dir = pm.normalize(cwd);
  let parentsExamined = 0;

  for (;;) {
    if (deadline !== null && Date.now() >= deadline) {
      return {
        repo_root: null,
        repo_root_status: 'timed_out',
        reason: `repo root search exceeded timeoutMs=${options.timeoutMs}ms`,
      };
    }

    const gitPath = pm.join(dir, '.git');
    let gitStat: Stats | null = null;
    try {
      gitStat = fsImpl.lstatSync(gitPath);
    } catch (error) {
      const code = fsErrorCode(error);
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        gitStat = null; // No `.git` here: check bare markers, then go up.
      } else if (code === 'EACCES' || code === 'EPERM') {
        return {
          repo_root: null,
          repo_root_status: 'unavailable',
          reason: `cannot read ${gitPath} (permission denied)`,
        };
      } else {
        return {
          repo_root: null,
          repo_root_status: 'unavailable',
          reason: `cannot stat ${gitPath} (${code ?? 'unknown error'})`,
        };
      }
    }

    if (gitStat !== null) {
      // A symlinked `.git` is followed once; a broken link is a broken
      // repo marker, not an invitation to keep walking.
      let kind: 'directory' | 'file' | 'other' = 'other';
      if (gitStat.isSymbolicLink()) {
        try {
          const target = fsImpl.statSync(gitPath);
          kind = target.isDirectory()
            ? 'directory'
            : target.isFile()
              ? 'file'
              : 'other';
        } catch {
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `.git at ${gitPath} is a broken symlink`,
          };
        }
      } else if (gitStat.isDirectory()) {
        kind = 'directory';
      } else if (gitStat.isFile()) {
        kind = 'file';
      }

      if (kind === 'directory') {
        // Every real git dir has HEAD; an empty `.git` is not a root.
        try {
          const head = fsImpl.statSync(pm.join(gitPath, 'HEAD'));
          if (!head.isFile()) {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `.git at ${gitPath} has a non-file HEAD`,
            };
          }
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'ENOENT' || code === 'ENOTDIR') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `.git at ${gitPath} has no HEAD (broken repository marker)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot read HEAD in .git at ${gitPath} (${code ?? 'unknown error'})`,
          };
        }
        return {
          repo_root: dir,
          repo_root_status: 'found',
          reason: `found .git directory at ${gitPath}`,
        };
      }

      if (kind === 'file') {
        let content: string;
        try {
          content = fsImpl.readFileSync(gitPath, 'utf8');
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'EACCES' || code === 'EPERM') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `cannot read .git file at ${gitPath} (permission denied)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot read .git file at ${gitPath} (${code ?? 'unknown error'})`,
          };
        }
        const target = parseGitDirFile(content);
        if (target === null) {
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `.git file at ${gitPath} has no gitdir: pointer (malformed marker)`,
          };
        }
        const gitDir = pm.isAbsolute(target)
          ? pm.normalize(target)
          : pm.resolve(dir, target);
        try {
          if (!fsImpl.statSync(gitDir).isDirectory()) {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `gitdir target ${gitDir} is not a directory (broken worktree pointer)`,
            };
          }
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'ENOENT' || code === 'ENOTDIR') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `gitdir target ${gitDir} does not exist (broken worktree pointer)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot stat gitdir target ${gitDir} (${code ?? 'unknown error'})`,
          };
        }
        return {
          repo_root: dir,
          repo_root_status: 'found',
          reason: `found .git file at ${gitPath} pointing at ${gitDir}`,
        };
      }

      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `.git at ${gitPath} is neither a file nor a directory`,
      };
    }

    // No `.git` here: is this directory itself a bare repository?
    // A bare repo has no worktree, so it must not be reported as one.
    const bare = isBareRepository(dir, pm, fsImpl);
    if (bare === 'yes') {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `${dir} is a bare repository (no worktree root)`,
      };
    }
    if (bare === 'unknown') {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `cannot read ${dir} to rule out a bare repository (permission denied)`,
      };
    }

    const parent = pm.dirname(dir);
    if (parent === dir) {
      return {
        repo_root: null,
        repo_root_status: 'not_git',
        reason: 'reached filesystem root without finding .git',
      };
    }
    parentsExamined += 1;
    if (parentsExamined > maxParentLevels) {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `exceeded ${maxParentLevels} parent levels without finding .git`,
      };
    }
    dir = parent;
  }
}

/**
 * Bare-repo probe for one directory: `'yes'` when it has a readable
 * `HEAD` with git-shaped content plus `objects/` and `refs/`
 * directories; `'no'` when any marker is simply absent; `'unknown'`
 * when a marker cannot be read (permission error) — fail closed.
 */
function isBareRepository(
  dir: string,
  pm: ReturnType<typeof pathModule>,
  fsImpl: RepoRootFs,
): 'yes' | 'no' | 'unknown' {
  let head: string;
  try {
    const headStat = fsImpl.statSync(pm.join(dir, 'HEAD'));
    if (!headStat.isFile()) return 'no';
    head = fsImpl.readFileSync(pm.join(dir, 'HEAD'), 'utf8');
  } catch (error) {
    const code = fsErrorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') return 'no';
    return 'unknown';
  }
  if (!isBareHeadContent(head)) return 'no';
  for (const sub of ['objects', 'refs']) {
    try {
      if (!fsImpl.statSync(pm.join(dir, sub)).isDirectory()) return 'no';
    } catch (error) {
      const code = fsErrorCode(error);
      if (code === 'ENOENT' || code === 'ENOTDIR') return 'no';
      return 'unknown';
    }
  }
  return 'yes';
}
