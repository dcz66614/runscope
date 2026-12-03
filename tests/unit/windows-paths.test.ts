/**
 * P035-T013-FIX-01: Windows-style path handling (F-01) + Windows
 * redaction case folding (F-11).
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero
 * deps). Run with `npm test`.
 *
 * How Windows paths are exercised on Linux: backslashes are legal
 * filename characters on POSIX, so a Windows-style target is placed
 * inside a temp directory whose literal name contains the backslashes
 * (e.g. `<tmp>/C:\Users\sam\RunScope`).
 *
 * Scope note (F-01): on Linux there is NO end-to-end behaviour that
 * distinguishes the pre-fix code from the fix — POSIX treats `\` as
 * an ordinary filename character, so the old `lastIndexOf('/')`
 * computation still yields a writable tmp directory and `rename`
 * still lands the file. The deterministic guard for F-01 is
 * therefore the `splitAtomicTarget` unit test, which pins the
 * computed dir/base for drive-letter, UNC, POSIX and bare targets;
 * the end-to-end tests are regression guards (write lands at the
 * intended absolute target, no `.tmp-` residue).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_SCHEMA } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { createDefaultConfig } from '../../src/store/config.ts';
import {
  JsonlStore,
  configPath,
  loadConfigFile,
  saveConfigFile,
  splitAtomicTarget,
  writeFileAtomic,
} from '../../src/store/jsonl.ts';

async function tempDir(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'runscope-t013-fix01-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function makeEvent(overrides: Partial<RunScopeEvent> = {}): RunScopeEvent {
  return {
    schema: EVENT_SCHEMA,
    event_id: 'evt_01',
    timestamp: '2026-11-29T10:03:24.000Z',
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_9f2abc',
    session_quality: 'exact',
    tool_call_id: 'tool_004',
    execution_id: 'exec_01',
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'PATH_PROBE',
    command_family: 'pwd',
    exit_code: 0,
    duration_ms: 1,
    sequence: 1,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// F-01: splitAtomicTarget pure cases — the deterministic guard for the
// fix (see the scope note in the file header).
// ---------------------------------------------------------------------------

test('splitAtomicTarget: drive-letter, UNC, POSIX and bare targets (F-01)', () => {
  assert.deepEqual(
    splitAtomicTarget('C:\\Users\\sam\\AppData\\Local\\RunScope\\config.json'),
    { dir: 'C:\\Users\\sam\\AppData\\Local\\RunScope', base: 'config.json' },
  );
  assert.deepEqual(
    splitAtomicTarget('\\\\server\\share\\RunScope\\config.json'),
    { dir: '\\\\server\\share\\RunScope', base: 'config.json' },
  );
  assert.deepEqual(
    splitAtomicTarget('/home/sam/.local/state/runscope/config.json'),
    { dir: '/home/sam/.local/state/runscope', base: 'config.json' },
  );
  assert.deepEqual(splitAtomicTarget('config.json'), { dir: '.', base: 'config.json' });
  assert.deepEqual(splitAtomicTarget('C:\\config.json'), { dir: 'C:\\', base: 'config.json' });
});

test('writeFileAtomic: Windows drive-letter target writes and leaves no tmp residue (F-01)', async (t) => {
  const dir = await tempDir(t);
  // On POSIX a literal directory named `C:\Users\sam\RunScope` exercises
  // the backslash split; on Windows that join() spells an invalid nested
  // path (the mkdir itself throws before the product runs), so use a
  // real subdirectory — the target still carries a drive letter, which
  // is what the F-01 split logic is about.
  const winDir =
    process.platform === 'win32' ? join(dir, 'RunScope') : join(dir, 'C:\\Users\\sam\\RunScope');
  await mkdir(winDir, { recursive: true });
  const target = join(winDir, 'config.json');
  await writeFileAtomic(target, '{"a":1}\n');
  assert.equal(await readFile(join(winDir, 'config.json'), 'utf8'), '{"a":1}\n');
  assert.deepEqual(
    (await readdir(winDir)).filter((n) => n.includes('.tmp-')),
    [],
  );
});

test('writeFileAtomic: UNC target writes and leaves no tmp residue (F-01)', async (t) => {
  const dir = await tempDir(t);
  const winDir = join(dir, '\\\\server\\share\\RunScope');
  await mkdir(winDir, { recursive: true });
  const target = join(winDir, 'config.json');
  await writeFileAtomic(target, '{"a":2}\n');
  assert.equal(await readFile(join(winDir, 'config.json'), 'utf8'), '{"a":2}\n');
  assert.deepEqual(
    (await readdir(winDir)).filter((n) => n.includes('.tmp-')),
    [],
  );
});

test('saveConfigFile: Windows-style dir round-trips (F-01 regression)', async (t) => {
  const dir = await tempDir(t);
  // Regression guard only: on Linux the POSIX join() masks the F-01
  // bug for this path (the final separator is '/'), so this passes
  // pre-fix too; the splitAtomicTarget test is the F-01 guard.
  // On Windows the literal `C:\Users\...` join spells an invalid nested
  // path, so use a real subdirectory (still a drive-letter target).
  const winDir =
    process.platform === 'win32' ? join(dir, 'RunScope') : join(dir, 'C:\\Users\\sam\\RunScope');
  await saveConfigFile(winDir, { ...createDefaultConfig(), retention_days: 7 });
  assert.equal(await readFile(configPath(winDir), 'utf8').then((s) => JSON.parse(s).retention_days), 7);
  assert.equal((await loadConfigFile(winDir)).config.retention_days, 7);
});

// ---------------------------------------------------------------------------
// F-11: export --redact case folding on win32
// ---------------------------------------------------------------------------

test('exportRedacted: win32 home prefix is redacted from lowercased cwd_key (F-11)', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({
    cwd: 'C:\\Users\\sam\\work\\monorepo',
    cwd_key: 'c:\\users\\sam\\work\\monorepo',
    repo_root: 'C:\\Users\\sam\\work\\monorepo',
  }));
  const dest = join(dir, 'export.jsonl');
  await store.exportRedacted(dest, {
    redactPaths: true,
    homeDir: 'C:\\Users\\sam',
    platform: 'win32',
  });
  const text = await readFile(dest, 'utf8');
  assert.equal(text.toLowerCase().includes('sam'), false, `username leaked in export: ${text}`);
  // Parse the JSON: the raw file text escapes backslashes, so compare
  // decoded values, not substrings.
  const exported = JSON.parse(text.split('\n')[0] as string) as RunScopeEvent;
  assert.equal(exported.cwd, '~\\work\\monorepo');
  assert.equal(exported.cwd_key, '~\\work\\monorepo');
  assert.equal(exported.repo_root, '~\\work\\monorepo');
});

test('exportRedacted: win32 case folding applies without an explicit platform (F-11)', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({
    cwd: 'C:\\Users\\sam\\work\\monorepo',
    cwd_key: 'c:\\users\\sam\\work\\monorepo',
    repo_root: 'C:\\Users\\sam\\work\\monorepo',
  }));
  const dest = join(dir, 'export.jsonl');
  // No `platform` given: a backslash homeDir must imply win32 semantics.
  await store.exportRedacted(dest, { redactPaths: true, homeDir: 'C:\\Users\\sam' });
  const text = await readFile(dest, 'utf8');
  assert.equal(text.toLowerCase().includes('sam'), false, `username leaked in export: ${text}`);
  const exported = JSON.parse(text.split('\n')[0] as string) as RunScopeEvent;
  assert.equal(exported.cwd_key, '~\\work\\monorepo');
});

test('exportRedacted: win32 exact home match differing only in case redacts to ~ (F-11)', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({
    cwd: 'C:\\Users\\Sam',
    cwd_key: 'c:\\users\\sam',
    repo_root: 'C:\\Users\\Sam',
  }));
  const dest = join(dir, 'export.jsonl');
  await store.exportRedacted(dest, {
    redactPaths: true,
    homeDir: 'C:\\Users\\sam',
    platform: 'win32',
  });
  const text = await readFile(dest, 'utf8');
  assert.equal(text.toLowerCase().includes('sam'), false, `username leaked in export: ${text}`);
  assert.ok(text.includes('"cwd_key":"~"'), text);
});

test('exportRedacted: POSIX redaction stays case-sensitive (F-11 guard)', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({
    cwd: '/home/testuser/work',
    cwd_key: '/home/testuser/work',
    repo_root: '/home/testuser/work',
  }));
  const dest = join(dir, 'export.jsonl');
  await store.exportRedacted(dest, {
    redactPaths: true,
    homeDir: '/home/TestUser',
    platform: 'posix',
  });
  const text = await readFile(dest, 'utf8');
  // Case differs, so on POSIX this is a different directory: no redaction.
  assert.ok(text.includes('/home/testuser/work'), text);
  assert.equal(text.includes('~/work'), false);
});
