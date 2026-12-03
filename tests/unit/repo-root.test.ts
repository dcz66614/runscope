/**
 * P035-T003 unit tests: Git worktree root detection.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict`.
 * Run with:
 *   node --test tests/unit/path-normalize.test.ts tests/unit/repo-root.test.ts
 *
 * Oracle: `git -C <cwd> rev-parse --show-toplevel` is called ONLY inside
 * these tests (never by production code) and its output is compared with
 * `findRepoRoot` for the real-repo cases. Bare repos, malformed markers
 * and depth limits have no git-oracle equivalent that returns a root,
 * so they are asserted directly against the fail-closed contract.
 * Windows/UNC walks and permission errors run through the injectable
 * `RepoRootFs` seam with a fake in-memory filesystem (a literal Windows
 * path cannot be walked on this Linux VM — WINDOWS_NOT_TESTED for the
 * real fs half, see the T003 receipt).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as posixPath from 'node:path/posix';
import * as win32Path from 'node:path/win32';
import {
  MAX_PARENT_LEVELS,
  findRepoRoot,
  isBareHeadContent,
  parseGitDirFile,
} from '../../src/core/repo-root.ts';
import type { RepoRootFs } from '../../src/core/repo-root.ts';

const GIT_USER = ['-c', 'user.name=RunScope Test', '-c', 'user.email=test@example.invalid'];

/** Run git in `cwd`; throws on failure (callers that expect failure use the oracle). */
function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', [...GIT_USER, ...args], { cwd, encoding: 'utf8' });
}

/** Test oracle: git's own answer, or null when git refuses (not a worktree). */
function gitTopLevel(cwd: string): string | null {
  try {
    const out = execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
    }).trim();
    // git prints forward slashes even on Windows; normalize to the host
    // separator before comparing with paths built by path.join.
    return process.platform === 'win32' ? out.replace(/\//g, '\\') : out;
  } catch {
    return null;
  }
}

function tmpRoot(t: { after: (fn: () => void) => void }): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'runscope-t003-rr-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** `git init` + one commit so worktrees/submodules are possible. */
function initRepo(dir: string): void {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'README.md'), 'x\n');
  git(dir, 'add', 'README.md');
  git(dir, 'commit', '-q', '-m', 'init');
}

function codedError(code: string): NodeJS.ErrnoException {
  const error = new Error(`${code}: synthetic`) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test('parseGitDirFile: valid pointer, CRLF, malformed and empty inputs', () => {
  assert.equal(parseGitDirFile('gitdir: /x/.git/worktrees/wt\n'), '/x/.git/worktrees/wt');
  assert.equal(parseGitDirFile('gitdir: ../.git/modules/sub\r\n'), '../.git/modules/sub');
  assert.equal(parseGitDirFile('gitdir: C:/work/main/.git/worktrees/wt\n'), 'C:/work/main/.git/worktrees/wt');
  assert.equal(parseGitDirFile('not a git file\n'), null);
  assert.equal(parseGitDirFile('gitdir: \n'), null);
  assert.equal(parseGitDirFile(''), null);
});

test('isBareHeadContent: ref pointer and detached SHA pass, junk fails', () => {
  assert.equal(isBareHeadContent('ref: refs/heads/main\n'), true);
  assert.equal(isBareHeadContent('a'.repeat(40)), true);
  assert.equal(isBareHeadContent('a'.repeat(64)), true);
  assert.equal(isBareHeadContent('hello\n'), false);
  assert.equal(isBareHeadContent(''), false);
});

test('MAX_PARENT_LEVELS is the frozen 64', () => {
  assert.equal(MAX_PARENT_LEVELS, 64);
});

// ---------------------------------------------------------------------------
// Real git repos (POSIX), oracle-checked
// ---------------------------------------------------------------------------

test('findRepoRoot: normal repo, deep subdir — matches git oracle', (t) => {
  const root = tmpRoot(t);
  const repo = join(root, 'repo');
  initRepo(repo);
  const deep = join(repo, 'apps', 'web', 'src');
  mkdirSync(deep, { recursive: true });
  const out = findRepoRoot(deep);
  assert.equal(out.repo_root_status, 'found');
  assert.equal(out.repo_root, repo);
  assert.equal(gitTopLevel(deep), repo);
  // The repo root itself is also found.
  assert.equal(findRepoRoot(repo).repo_root, repo);
});

test('findRepoRoot: plain directory with no .git anywhere — not_git, oracle agrees', (t) => {
  const root = tmpRoot(t);
  const plain = join(root, 'a', 'b', 'c');
  mkdirSync(plain, { recursive: true });
  const out = findRepoRoot(plain);
  assert.deepEqual(
    { repo_root: out.repo_root, repo_root_status: out.repo_root_status },
    { repo_root: null, repo_root_status: 'not_git' },
  );
  assert.equal(gitTopLevel(plain), null);
});

test('findRepoRoot: nearest root wins — nested repo shadows the outer one', (t) => {
  const root = tmpRoot(t);
  const outer = join(root, 'outer');
  initRepo(outer);
  const inner = join(outer, 'inner');
  initRepo(inner);
  const deep = join(inner, 'src');
  mkdirSync(deep, { recursive: true });
  assert.equal(findRepoRoot(deep).repo_root, inner);
  assert.equal(gitTopLevel(deep), inner);
  assert.equal(findRepoRoot(join(outer, 'other')).repo_root, outer);
});

test('findRepoRoot: linked worktree — .git file with gitdir pointer, matches oracle', (t) => {
  const root = tmpRoot(t);
  const main = join(root, 'main');
  initRepo(main);
  const wt = join(root, 'wt1');
  git(main, 'worktree', 'add', wt);
  assert.ok(existsSync(join(wt, '.git')));
  assert.equal(readFileSync(join(wt, '.git'), 'utf8').startsWith('gitdir: '), true);
  const deep = join(wt, 'src');
  mkdirSync(deep, { recursive: true });
  const out = findRepoRoot(deep);
  assert.equal(out.repo_root_status, 'found');
  assert.equal(out.repo_root, wt);
  assert.equal(gitTopLevel(deep), wt);
  // The main checkout is untouched by the worktree lookup.
  assert.equal(findRepoRoot(main).repo_root, main);
});

test('findRepoRoot: submodule — .git file pointing at ../.git/modules/<name>, matches oracle', (t) => {
  const root = tmpRoot(t);
  const sub = join(root, 'subrepo');
  initRepo(sub);
  const superRepo = join(root, 'super');
  initRepo(superRepo);
  execFileSync(
    'git',
    [...GIT_USER, '-c', 'protocol.file.allow=always', 'submodule', 'add', sub, 'sub'],
    { cwd: superRepo, encoding: 'utf8' },
  );
  const subDeep = join(superRepo, 'sub', 'lib');
  mkdirSync(subDeep, { recursive: true });
  const out = findRepoRoot(subDeep);
  assert.equal(out.repo_root_status, 'found');
  assert.equal(out.repo_root, join(superRepo, 'sub'));
  assert.equal(gitTopLevel(subDeep), join(superRepo, 'sub'));
  // Outside the submodule, the superproject root is the answer.
  assert.equal(findRepoRoot(join(superRepo, 'other')).repo_root, superRepo);
});

test('findRepoRoot: bare repository — null + unavailable, never cwd as root', (t) => {
  const root = tmpRoot(t);
  const bare = join(root, 'bare.git');
  execFileSync('git', ['init', '-q', '--bare', bare], { encoding: 'utf8' });
  const inside = join(bare, 'objects', 'pack');
  const out = findRepoRoot(inside);
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'unavailable');
  assert.match(out.reason, /bare repository/);
  // git itself refuses --show-toplevel in a bare repo (no worktree).
  assert.equal(gitTopLevel(inside), null);
  assert.equal(findRepoRoot(bare).repo_root, null);
  assert.equal(findRepoRoot(bare).repo_root_status, 'unavailable');
});

// ---------------------------------------------------------------------------
// Fail-closed markers (no oracle root exists for these)
// ---------------------------------------------------------------------------

test('findRepoRoot: malformed .git file / dangling gitdir / empty .git dir — unavailable, not an outer root', (t) => {
  const root = tmpRoot(t);
  const outer = join(root, 'outer');
  initRepo(outer);

  const badFile = join(outer, 'badfile');
  mkdirSync(badFile, { recursive: true });
  writeFileSync(join(badFile, '.git'), 'this is not a gitdir pointer\n');
  let out = findRepoRoot(badFile);
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'unavailable');

  const dangling = join(outer, 'dangling');
  mkdirSync(dangling, { recursive: true });
  writeFileSync(join(dangling, '.git'), 'gitdir: /definitely/not/a/gitdir\n');
  out = findRepoRoot(dangling);
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'unavailable');

  const emptyGit = join(outer, 'emptygit');
  mkdirSync(join(emptyGit, '.git'), { recursive: true });
  out = findRepoRoot(emptyGit);
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'unavailable');
  assert.match(out.reason, /HEAD/);
});

// ---------------------------------------------------------------------------
// Overrides, degenerate inputs, depth limit, timeout
// ---------------------------------------------------------------------------

test('findRepoRoot: GIT_DIR / GIT_WORK_TREE overrides force unavailable; empty value is unset', (t) => {
  const root = tmpRoot(t);
  const repo = join(root, 'repo');
  initRepo(repo);
  const deep = join(repo, 'src');
  mkdirSync(deep, { recursive: true });
  assert.equal(findRepoRoot(deep, { env: { GIT_DIR: '/elsewhere' } }).repo_root_status, 'unavailable');
  assert.equal(findRepoRoot(deep, { env: { GIT_WORK_TREE: '/elsewhere' } }).repo_root_status, 'unavailable');
  assert.equal(findRepoRoot(deep, { env: { GIT_DIR: '/x', GIT_WORK_TREE: '/y' } }).repo_root, null);
  // Empty override values count as unset: normal lookup resumes.
  assert.equal(findRepoRoot(deep, { env: { GIT_DIR: '', GIT_WORK_TREE: '' } }).repo_root, repo);
  // ...and the real environment on this VM has no such overrides.
  assert.equal(findRepoRoot(deep).repo_root, repo);
});

test('findRepoRoot: null / relative cwd — unavailable, never guessed', () => {
  assert.equal(findRepoRoot(null).repo_root, null);
  assert.equal(findRepoRoot(null).repo_root_status, 'unavailable');
  assert.equal(findRepoRoot('relative/path').repo_root_status, 'unavailable');
  assert.equal(findRepoRoot('').repo_root_status, 'unavailable');
});

test('findRepoRoot: depth limit — repo beyond maxParentLevels is unavailable, inside it is found', (t) => {
  const root = tmpRoot(t);
  const repo = join(root, 'repo');
  initRepo(repo);
  const deep = join(repo, 'a', 'b', 'c');
  mkdirSync(deep, { recursive: true });
  // Repo root is 3 parents above `deep`; a budget of 1 must not find it.
  const limited = findRepoRoot(deep, { maxParentLevels: 1 });
  assert.equal(limited.repo_root, null);
  assert.equal(limited.repo_root_status, 'unavailable');
  assert.match(limited.reason, /parent levels/);
  assert.equal(findRepoRoot(deep, { maxParentLevels: 3 }).repo_root, repo);
  assert.equal(findRepoRoot(deep).repo_root, repo);
});

test('findRepoRoot: timeoutMs=0 — timed_out, not a guessed root', (t) => {
  const root = tmpRoot(t);
  const repo = join(root, 'repo');
  initRepo(repo);
  const out = findRepoRoot(join(repo, 'src'), { timeoutMs: 0 });
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'timed_out');
});

// ---------------------------------------------------------------------------
// Fake filesystem: Windows/UNC walks + unreadable directories
// ---------------------------------------------------------------------------

type FakeEntry =
  | { kind: 'dir' }
  | { kind: 'file'; content: string }
  | { kind: 'symlink'; target: string };

/** In-memory fs keyed by exact platform path strings. */
function fakeFs(entries: Map<string, FakeEntry>): RepoRootFs {
  const resolveEntry = (p: string): FakeEntry | undefined => {
    const entry = entries.get(p);
    if (entry?.kind === 'symlink') return entries.get(entry.target);
    return entry;
  };
  const asStats = (entry: FakeEntry | undefined, p: string): never => {
    if (entry === undefined) throw codedError('ENOENT');
    const base = {
      isDirectory: () => entry.kind === 'dir',
      isFile: () => entry.kind === 'file',
      isSymbolicLink: () => entry.kind === 'symlink',
    };
    return base as never;
  };
  return {
    lstatSync: (p: string) => {
      const entry = entries.get(p);
      if (entry === undefined) throw codedError('ENOENT');
      return asStats(entry, p);
    },
    statSync: (p: string) => asStats(resolveEntry(p), p),
    readFileSync: (p: string) => {
      const entry = resolveEntry(p);
      if (entry === undefined) throw codedError('ENOENT');
      if (entry.kind !== 'file') throw codedError('EISDIR');
      return entry.content;
    },
  };
}

test('findRepoRoot (fake fs, win32): UNC share worktree root is found', () => {
  const entries = new Map<string, FakeEntry>([
    ['\\\\server\\share\\proj', { kind: 'dir' }],
    ['\\\\server\\share\\proj\\.git', { kind: 'dir' }],
    ['\\\\server\\share\\proj\\.git\\HEAD', { kind: 'file', content: 'ref: refs/heads/main\n' }],
    ['\\\\server\\share\\proj\\src', { kind: 'dir' }],
    ['\\\\server\\share\\proj\\src\\deep', { kind: 'dir' }],
  ]);
  const out = findRepoRoot('\\\\server\\share\\proj\\src\\deep', {
    platform: 'win32',
    fs: fakeFs(entries),
  });
  assert.equal(out.repo_root_status, 'found');
  assert.equal(out.repo_root, '\\\\server\\share\\proj');
});

test('findRepoRoot (fake fs, win32): worktree .git file with forward-slash gitdir resolves', () => {
  const entries = new Map<string, FakeEntry>([
    ['C:\\work\\wt', { kind: 'dir' }],
    ['C:\\work\\wt\\.git', { kind: 'file', content: 'gitdir: C:/work/main/.git/worktrees/wt\n' }],
    ['C:\\work\\main\\.git\\worktrees\\wt', { kind: 'dir' }],
    ['C:\\work\\main\\.git\\worktrees\\wt\\HEAD', { kind: 'file', content: 'ref: refs/heads/main\n' }],
  ]);
  const out = findRepoRoot('C:\\work\\wt', { platform: 'win32', fs: fakeFs(entries) });
  assert.equal(out.repo_root_status, 'found');
  assert.equal(out.repo_root, 'C:\\work\\wt');
});

test('findRepoRoot (fake fs): unreadable directory — unavailable, not not_git', () => {
  const fsImpl: RepoRootFs = {
    lstatSync: () => { throw codedError('EACCES'); },
    statSync: () => { throw codedError('EACCES'); },
    readFileSync: () => { throw codedError('EACCES'); },
  };
  const out = findRepoRoot('/work/secret/deep', { fs: fsImpl });
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'unavailable');
  assert.match(out.reason, /permission denied/);
});

test('findRepoRoot (fake fs, posix): walk stops at filesystem root with not_git', () => {
  const entries = new Map<string, FakeEntry>([['/', { kind: 'dir' }]]);
  // posix dirname('/') === '/', so the walk checks '/' once then reports.
  const out = findRepoRoot('/', { platform: 'posix', fs: fakeFs(entries) });
  assert.equal(out.repo_root, null);
  assert.equal(out.repo_root_status, 'not_git');
});

// Sanity: the platform path flavours used above behave as assumed.
test('platform path flavours: win32 join/parse on a POSIX host', () => {
  assert.equal(win32Path.join('C:\\work\\wt', '.git'), 'C:\\work\\wt\\.git');
  assert.equal(posixPath.join('/a', '.git'), '/a/.git');
  assert.equal(win32Path.dirname('\\\\server\\share\\proj\\src'), '\\\\server\\share\\proj');
});
