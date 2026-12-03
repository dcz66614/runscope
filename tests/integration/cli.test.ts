/**
 * P035-T010 CLI integration tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run: `node --test tests/integration/cli.test.ts` or `npm test` (whole suite).
 *
 * Coverage contract (task card P035-T010, PROJECT_BOOK §5.2/§5.3, FR-12):
 * - init: creates config + store; second init exits 0 and does not clear
 *   or overwrite an existing config.
 * - doctor: all-OK on a healthy env; FAIL + non-zero exit when the store
 *   directory cannot be created (path is an existing file).
 * - install codex --project: merges only RunScope's own Pre/Post entries,
 *   preserves user entries, backs up the original file byte-identically,
 *   is idempotent on a second run, and refuses invalid existing JSON
 *   without touching it (manual guidance printed).
 * - uninstall: removes only RunScope entries (user entries intact),
 *   --restore restores the install backup, --no-restore keeps it;
 *   an invalid hooks.json exits non-zero and is left untouched.
 *   (Secondary-adapter plugin install/uninstall was removed in FIX-R2-03:
 *   SPEC_AMENDMENT_A; `runscope install` only accepts `codex`.)
 * - timeline: §5.3 format (TIME/CALL/CWD/EVENT + session anchor row +
 *   findings), normal transitions never rendered as red (no ANSI escapes
 *   at all), PATH_PROBE_LOOP detected from a seeded probe run, empty
 *   store prints an explicit empty message with exit 0, --last limits rows.
 * - export --redact: output contains no forbidden field keys and the
 *   home prefix is redacted to ~.
 * - prune --days: deletes only expired events (uses retention.ts).
 * - data delete --all: refuses without confirmation (exit non-zero, files
 *   intact); --yes deletes records + index but keeps config unless
 *   --include-config is passed.
 * - exec: records the real child PID and the real exit code; a failing
 *   command's exit code is passed through (exit 3, not swallowed).
 * - usage: unknown command / missing arguments exit non-zero with usage.
 * - Windows path logic (platform option): resolveStoreDir win32 and
 *   makeCwdKey win32 case-folding — filesystem behaviour on Windows is
 *   WINDOWS_NOT_TESTED on this VM.
 *
 * Every test uses fresh `fs.mkdtemp` directories in the system temp area
 * and removes them afterwards — no test ever writes into the repo, the
 * user's real ~/.codex, ~/.config, or any directory outside the temp area.
 * All commands, cwds and session ids in this file are synthetic.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EVENT_SCHEMA, FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { makeCwdKey } from '../../src/core/path-normalize.ts';
import {
  buildCodexHookCommand,
  findLatestBackup,
  isRunScopeHookCommand,
  mergeCodexHooksConfig,
  removeRunScopeHooksConfig,
} from '../../src/cli.ts';
import { createDefaultConfig } from '../../src/store/config.ts';
import { JsonlStore, resolveStoreDir } from '../../src/store/jsonl.ts';

const REPO_ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const CLI_PATH = join(REPO_ROOT, 'src', 'cli.ts');

interface TempDirs {
  store: string;
  project: string;
}

function tempDirs(t: { after: (fn: () => void) => void }): TempDirs {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t010-store-'));
  const project = mkdtempSync(join(tmpdir(), 'runscope-t010-proj-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  });
  return { store, project };
}

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Run the real CLI as a subprocess (type-stripped .ts, Node 24). */
function runCli(
  args: string[],
  options: { storeDir?: string; cwd?: string; input?: string; env?: NodeJS.ProcessEnv } = {},
): CliResult {
  const env: NodeJS.ProcessEnv = { ...process.env, ...(options.env ?? {}) };
  if (options.storeDir !== undefined) env['RUNSCOPE_STORE_DIR'] = options.storeDir;
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: options.cwd ?? process.cwd(),
    env,
    encoding: 'utf8',
    input: options.input ?? '',
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function makeEvent(overrides: Partial<RunScopeEvent> = {}): RunScopeEvent {
  return {
    schema: EVENT_SCHEMA,
    event_id: `evt_${overrides.execution_id ?? 'x'}`,
    timestamp: '2026-11-29T10:03:24.000Z',
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_9f2abc',
    session_quality: 'exact',
    tool_call_id: 'tool_004',
    execution_id: 'exec_01',
    os_pid: null,
    cwd: '/tmp/runscope-t010-work',
    cwd_key: '/tmp/runscope-t010-work',
    cwd_status: 'resolved',
    repo_root: null,
    repo_root_status: 'not_git',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: null,
    duration_ms: null,
    sequence: 0,
    ...overrides,
  };
}

async function seedEvents(
  storeDir: string,
  events: RunScopeEvent[],
): Promise<void> {
  const store = new JsonlStore(storeDir);
  for (const event of events) {
    await store.appendEvent(event);
  }
}

function countRunScopeHookCommands(text: string): number {
  const matches = text.match(/RUNSCOPE_STORE_DIR/g);
  return matches === null ? 0 : matches.length;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8')) as unknown;
}

// ---------------------------------------------------------------------------
// init / doctor
// ---------------------------------------------------------------------------

test('init creates config and store; second init exits 0 and keeps the existing config', async (t) => {
  const { store } = tempDirs(t);
  const first = runCli(['init'], { storeDir: store });
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /initialized/);
  assert.equal(existsSync(join(store, 'config.json')), true);
  assert.equal(existsSync(join(store, 'events.jsonl')), true);

  // Change a setting, then init again: it must not be cleared.
  const config = readJson(join(store, 'config.json')) as Record<string, unknown>;
  config['retention_days'] = 7;
  writeFileSync(join(store, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
  const second = runCli(['init'], { storeDir: store });
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /already initialized/);
  const kept = readJson(join(store, 'config.json')) as Record<string, unknown>;
  assert.equal(kept['retention_days'], 7);
});

// F-06 (P035-T013-FIX-02): a corrupt or invalid config must be backed up
// before init replaces it with defaults; a missing config creates no backup.
test('init backs up a corrupt config before replacing it with defaults', async (t) => {
  const { store } = tempDirs(t);
  const garbage = '{ this is not json, retention_days=99';
  writeFileSync(join(store, 'config.json'), garbage);
  const result = runCli(['init'], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  const backups = readdirSync(store).filter((n) => n.startsWith('config.json.runscope-bak-'));
  assert.equal(backups.length, 1, `expected one backup file, found: ${backups.join(', ')}`);
  assert.equal(readFileSync(join(store, backups[0] as string), 'utf8'), garbage);
  const config = readJson(join(store, 'config.json')) as Record<string, unknown>;
  assert.equal(config['retention_days'], 30);
  assert.match(result.stdout, /backup/i);
});

test('init backs up an invalid config (privacy switch on) before replacing it; missing config creates no backup', async (t) => {
  const { store } = tempDirs(t);
  const invalid = {
    schema: 'runscope.config/v1',
    storage: 'platform-default',
    retention_days: 99,
    capture: { store_command_text: true, store_output: false, store_environment: false },
    analysis: { probe_loop_min_count: 3, probe_loop_max_gap_seconds: 90, probe_loop_consecutive_only: true },
    workspace_roots: ['/custom/root'],
  };
  writeFileSync(join(store, 'config.json'), `${JSON.stringify(invalid, null, 2)}\n`);
  const result = runCli(['init'], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  const backups = readdirSync(store).filter((n) => n.startsWith('config.json.runscope-bak-'));
  assert.equal(backups.length, 1, `expected one backup file, found: ${backups.join(', ')}`);
  const kept = readJson(join(store, backups[0] as string)) as Record<string, unknown>;
  assert.equal(kept['retention_days'], 99);
  assert.deepEqual(kept['workspace_roots'], ['/custom/root']);
  const config = readJson(join(store, 'config.json')) as Record<string, unknown>;
  assert.equal(config['retention_days'], 30);
  assert.deepEqual(config['workspace_roots'], []);

  // Missing config: init creates defaults and no backup file.
  const { store: fresh } = tempDirs(t);
  const created = runCli(['init'], { storeDir: fresh });
  assert.equal(created.status, 0, created.stderr);
  assert.equal(
    readdirSync(fresh).filter((n) => n.startsWith('config.json.runscope-bak-')).length,
    0,
  );
});

test('doctor passes on a healthy env and fails when the store dir cannot be created', async (t) => {
  const { store } = tempDirs(t);
  const ok = runCli(['init'], { storeDir: store });
  assert.equal(ok.status, 0, ok.stderr);
  const healthy = runCli(['doctor'], { storeDir: store });
  assert.equal(healthy.status, 0, healthy.stderr);
  for (const name of ['Node version', 'Store directory writable', 'Git available', 'Adapter files exist', 'Permissions']) {
    assert.match(healthy.stdout, new RegExp(`OK\\s+${name}`), healthy.stdout);
  }

  // Store path is an existing FILE: mkdir fails -> FAIL + non-zero exit.
  const fileAsDir = join(store, 'not-a-dir');
  writeFileSync(fileAsDir, 'x');
  const broken = runCli(['doctor'], { storeDir: fileAsDir });
  assert.notEqual(broken.status, 0);
  assert.match(broken.stdout, /FAIL Store directory writable/);
});

// ---------------------------------------------------------------------------
// install codex / uninstall
// ---------------------------------------------------------------------------

test('install codex merges only RunScope entries, backs up the original, and is idempotent', async (t) => {
  const { store, project } = tempDirs(t);
  const userHooks = {
    description: 'user hooks',
    hooks: {
      PreToolUse: [
        {
          matcher: 'Bash',
          hooks: [{ command: 'my-own-hook --flag', timeout: 5, type: 'command' }],
        },
        { matcher: 'OtherTool', hooks: [{ command: 'other-hook', type: 'command' }] },
      ],
    },
  };
  mkdirSync(join(project, '.codex'), { recursive: true });
  const hooksPath = join(project, '.codex', 'hooks.json');
  writeFileSync(hooksPath, `${JSON.stringify(userHooks, null, 2)}\n`);
  const originalText = readFileSync(hooksPath, 'utf8');

  const installed = runCli(['install', 'codex', '--project'], { storeDir: store, cwd: project });
  assert.equal(installed.status, 0, installed.stderr);
  assert.match(installed.stdout, /Backed up existing hooks config/);
  assert.match(installed.stdout, /Installed RunScope Codex hooks/);

  // Backup exists and is byte-identical to the original.
  const backups = readdirSync(join(project, '.codex')).filter((n) =>
    n.startsWith('hooks.json.runscope-bak-'),
  );
  assert.equal(backups.length, 1, `expected 1 backup, got ${backups.join(',')}`);
  assert.equal(readFileSync(join(project, '.codex', backups[0] as string), 'utf8'), originalText);

  // Merged config: user entries intact, RunScope entries added to Pre AND Post.
  const merged = readJson(hooksPath) as {
    description: string;
    hooks: Record<string, Array<{ matcher: string; hooks: Array<{ command: string }> }>>;
  };
  assert.equal(merged.description, 'user hooks');
  assert.equal(countRunScopeHookCommands(readFileSync(hooksPath, 'utf8')), 2);
  const preBash = merged.hooks['PreToolUse']?.find((g) => g.matcher === 'Bash');
  assert.ok(preBash);
  assert.equal(preBash.hooks.length, 2);
  assert.equal(preBash.hooks[0]?.command, 'my-own-hook --flag');
  assert.match(preBash.hooks[1]?.command ?? '', /adapters[/\\]+codex\.ts/);
  assert.equal(merged.hooks['PreToolUse']?.length, 2); // OtherTool group kept
  assert.equal(merged.hooks['PostToolUse']?.length, 1);
  assert.match(merged.hooks['PostToolUse']?.[0]?.hooks[0]?.command ?? '', /adapters[/\\]+codex\.ts/);

  // Second install: idempotent — file byte-identical, no duplicate entries, no new backup.
  const beforeSecond = readFileSync(hooksPath, 'utf8');
  const second = runCli(['install', 'codex', '--project'], { storeDir: store, cwd: project });
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /already installed/);
  assert.equal(readFileSync(hooksPath, 'utf8'), beforeSecond);
  assert.equal(countRunScopeHookCommands(beforeSecond), 2);
  assert.equal(
    readdirSync(join(project, '.codex')).filter((n) => n.startsWith('hooks.json.runscope-bak-')).length,
    1,
  );

  // Windows form (FIX-R2-06): `quoteArg` doubles every backslash, so a
  // command installed on Windows carries `adapters\\codex.ts`. The
  // matcher must recognise it — otherwise uninstall leaves the entries
  // behind and a second install duplicates them (Windows 422/16, #2/#3).
  // This block runs on every host: it builds the Windows spelling
  // through the real `buildCodexHookCommand`, so Linux covers the
  // matcher even though the CLI here only ever installs the POSIX form.
  const winCommand = buildCodexHookCommand(
    'C:\\work\\runscope\\src\\adapters\\codex.ts',
    'C:\\Users\\sam\\AppData\\Local\\RunScope',
  );
  assert.match(winCommand, /adapters\\\\codex\.ts/);
  assert.equal(isRunScopeHookCommand(winCommand), true);
  assert.equal(
    isRunScopeHookCommand(
      'RUNSCOPE_STORE_DIR="C:\\Users\\sam" node "C:\\work\\adapters\\codex.ts"',
    ),
    true,
    'single-backslash hand-written form',
  );
  assert.equal(isRunScopeHookCommand('my-own-hook --flag'), false);
  assert.equal(isRunScopeHookCommand('RUNSCOPE_STORE_DIR=x node other.js'), false);
  const winConfig = {
    hooks: {
      PreToolUse: [
        { matcher: 'Bash', hooks: [{ command: winCommand, timeout: 10, type: 'command' }] },
      ],
      PostToolUse: [
        { matcher: 'Bash', hooks: [{ command: winCommand, timeout: 10, type: 'command' }] },
      ],
    },
  };
  const remerge = mergeCodexHooksConfig(winConfig, winCommand);
  assert.equal(remerge.changed, false, 'second install must not duplicate a Windows-form entry');
  assert.equal(remerge.alreadyInstalled, true);
  const removed = removeRunScopeHooksConfig(winConfig);
  assert.equal(removed.changed, true, 'uninstall must remove Windows-form entries');
  assert.deepEqual(removed.config['hooks'], { PreToolUse: [], PostToolUse: [] });
});

test('install codex on a fresh project creates hooks.json; uninstall removes only RunScope entries and --restore brings back the backup', async (t) => {
  const { store, project } = tempDirs(t);
  const hooksPath = join(project, '.codex', 'hooks.json');

  const installed = runCli(['install', 'codex', '--project'], { storeDir: store, cwd: project });
  assert.equal(installed.status, 0, installed.stderr);
  assert.equal(existsSync(hooksPath), true);
  assert.equal(countRunScopeHookCommands(readFileSync(hooksPath, 'utf8')), 2);

  // Uninstall removes our entries; the Bash groups (which held only ours) go too.
  const uninstalled = runCli(['uninstall', '--project', '--no-restore'], { storeDir: store, cwd: project });
  assert.equal(uninstalled.status, 0, uninstalled.stderr);
  const after = readJson(hooksPath) as { hooks: Record<string, unknown[]> };
  assert.deepEqual(after.hooks, { PreToolUse: [], PostToolUse: [] });
});

test('uninstall keeps user entries intact and --restore restores the install backup', async (t) => {
  const { store, project } = tempDirs(t);
  mkdirSync(join(project, '.codex'), { recursive: true });
  const hooksPath = join(project, '.codex', 'hooks.json');
  const userHooks = {
    hooks: {
      PreToolUse: [
        { matcher: 'Bash', hooks: [{ command: 'my-own-hook', type: 'command' }] },
      ],
    },
  };
  writeFileSync(hooksPath, `${JSON.stringify(userHooks, null, 2)}\n`);
  const originalText = readFileSync(hooksPath, 'utf8');

  assert.equal(runCli(['install', 'codex', '--project'], { storeDir: store, cwd: project }).status, 0);
  const uninstalled = runCli(['uninstall', '--project', '--no-restore'], { storeDir: store, cwd: project });
  assert.equal(uninstalled.status, 0, uninstalled.stderr);
  // User entry intact, ours gone.
  const afterUninstall = readFileSync(hooksPath, 'utf8');
  assert.match(afterUninstall, /my-own-hook/);
  assert.equal(countRunScopeHookCommands(afterUninstall), 0);

  // --restore brings back the pre-install file byte-identically.
  const restored = runCli(['uninstall', '--project', '--restore'], { storeDir: store, cwd: project });
  assert.equal(restored.status, 0, restored.stderr);
  assert.match(restored.stdout, /Restored Codex hooks config from backup/);
  assert.equal(readFileSync(hooksPath, 'utf8'), originalText);
});

test('install codex refuses invalid existing hooks.json and leaves it untouched', async (t) => {
  const { store, project } = tempDirs(t);
  mkdirSync(join(project, '.codex'), { recursive: true });
  const hooksPath = join(project, '.codex', 'hooks.json');
  writeFileSync(hooksPath, '{ not valid json');
  const result = runCli(['install', 'codex', '--project'], { storeDir: store, cwd: project });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not valid JSON/);
  assert.match(result.stderr, /Manual Codex hook setup/);
  assert.equal(readFileSync(hooksPath, 'utf8'), '{ not valid json');
  assert.equal(
    readdirSync(join(project, '.codex')).filter((n) => n.startsWith('hooks.json.runscope-bak-')).length,
    0,
  );
});

test('install codex requires --project', async (t) => {
  const { store } = tempDirs(t);
  const result = runCli(['install', 'codex'], { storeDir: store });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires --project/);
});

// ---------------------------------------------------------------------------
// uninstall (F-04 order): invalid hooks.json still fails, file untouched
// ---------------------------------------------------------------------------

test('uninstall exits non-zero on invalid hooks.json and leaves it untouched', async (t) => {
  const { store, project } = tempDirs(t);
  mkdirSync(join(project, '.codex'), { recursive: true });
  const hooksPath = join(project, '.codex', 'hooks.json');
  writeFileSync(hooksPath, '{ not valid json');

  const uninstalled = runCli(['uninstall', '--project', '--no-restore'], { storeDir: store, cwd: project });
  assert.notEqual(uninstalled.status, 0);
  assert.match(uninstalled.stderr, /not valid JSON/);
  assert.equal(readFileSync(hooksPath, 'utf8'), '{ not valid json');
});

// ---------------------------------------------------------------------------
// timeline
// ---------------------------------------------------------------------------

test('timeline renders the §5.3 format, shows the probe loop, and never uses red/ANSI for normal transitions', async (t) => {
  const { store } = tempDirs(t);
  const base = join(store, 'work');
  const web = join(base, 'apps', 'web');
  mkdirSync(web, { recursive: true });
  const session = 'session_timeline_01';
  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_01', event_id: 'evt_01', session_id: session, timestamp: '2026-11-29T10:03:12.000Z', cwd: base, cwd_key: base, command_kind: 'OTHER', command_family: 'other' }),
    makeEvent({ execution_id: 'exec_02', event_id: 'evt_02', session_id: session, timestamp: '2026-11-29T10:03:18.000Z', cwd: web, cwd_key: web, command_kind: 'OTHER', command_family: 'other' }),
    makeEvent({ execution_id: 'exec_03', event_id: 'evt_03', session_id: session, timestamp: '2026-11-29T10:03:21.000Z', cwd: base, cwd_key: base, command_kind: 'OTHER', command_family: 'other' }),
    makeEvent({ execution_id: 'exec_04', event_id: 'evt_04', session_id: session, timestamp: '2026-11-29T10:03:24.000Z', cwd: base, cwd_key: base, command_kind: 'PATH_PROBE', command_family: 'pwd' }),
    makeEvent({ execution_id: 'exec_05', event_id: 'evt_05', session_id: session, timestamp: '2026-11-29T10:03:26.000Z', cwd: base, cwd_key: base, command_kind: 'PATH_PROBE', command_family: 'pwd' }),
    makeEvent({ execution_id: 'exec_06', event_id: 'evt_06', session_id: session, timestamp: '2026-11-29T10:03:28.000Z', cwd: base, cwd_key: base, command_kind: 'PATH_PROBE', command_family: 'pwd' }),
  ]);
  const result = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /TIME\s+CALL\s+CWD\s+EVENT/);
  assert.match(result.stdout, /SESSION_ANCHOR/);
  assert.match(result.stdout, /DESCENDANT/);
  assert.match(result.stdout, /ANCHOR_RETURN/);
  assert.match(result.stdout, /PATH_PROBE_LOOP/);
  assert.match(result.stdout, /Findings:\n- \[warning\] PATH_PROBE_LOOP/);
  assert.equal(result.stdout.includes('\x1b['), false, 'timeline must not emit ANSI escapes');
  assert.match(result.stdout, new RegExp(`session ${session}`));
});

test('timeline on an empty store prints an explicit empty message and exits 0; --last limits rows', async (t) => {
  const { store } = tempDirs(t);
  const empty = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.stdout, /No events recorded yet/);

  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_01', event_id: 'evt_01', timestamp: '2026-11-29T10:03:12.000Z' }),
    makeEvent({ execution_id: 'exec_02', event_id: 'evt_02', timestamp: '2026-11-29T10:03:13.000Z' }),
  ]);
  const lastOne = runCli(['timeline', '--last', '1'], { storeDir: store });
  assert.equal(lastOne.status, 0, lastOne.stderr);
  assert.match(lastOne.stdout, /c002/);
  assert.equal(lastOne.stdout.includes('c001'), false);
});

// ---------------------------------------------------------------------------
// F-02 (P035-T013-FIX-02): timeline --last must analyse the FULL store and
// only slice the display, so findings outside the slice are not lost.
// Review REPORT §11 B1/B2 stores: 40 events, 5 s apart.
//   B1: probe loop at events 8-10, cd pair at events 11-12 -> 2 findings.
//   B2: cd pair at events 10-11 (no loop) -> 1 finding.
// ---------------------------------------------------------------------------

function crossSliceEvents(variant: 'b1' | 'b2'): RunScopeEvent[] {
  const base = '/tmp/runscope-fix02-work';
  const web = join(base, 'apps', 'web');
  const session = `session_fix02_${variant}`;
  const events: RunScopeEvent[] = [];
  for (let i = 0; i < 40; i += 1) {
    const n = i + 1;
    const timestamp = new Date(Date.parse('2026-11-29T10:00:00.000Z') + i * 5000).toISOString();
    let kind: RunScopeEvent['command_kind'] = 'OTHER';
    let family: RunScopeEvent['command_family'] = 'other';
    let cwd = n % 2 === 0 ? base : web;
    if (variant === 'b1') {
      if (n >= 8 && n <= 10) {
        kind = 'PATH_PROBE';
        family = 'pwd';
        cwd = base;
      } else if (n === 11) {
        kind = 'CD_INTENT';
        family = 'cd';
        cwd = base;
      } else if (n === 12) {
        cwd = base; // next call still starts from the pre-cd dir
      }
    } else if (n === 10) {
      kind = 'CD_INTENT';
      family = 'cd';
      cwd = base;
    } else if (n === 11) {
      cwd = base; // next call still starts from the pre-cd dir
    }
    events.push(
      makeEvent({
        execution_id: `exec_${String(n).padStart(2, '0')}`,
        event_id: `evt_${String(n).padStart(2, '0')}`,
        session_id: session,
        timestamp,
        cwd,
        cwd_key: cwd,
        command_kind: kind,
        command_family: family,
      }),
    );
  }
  return events;
}

/** Finding count from `timeline` stdout (`N finding(s)` header, or `Findings: none`). */
function timelineFindingCount(stdout: string): number {
  const m = stdout.match(/(\d+) finding\(s\)/);
  if (m !== null) return Number(m[1]);
  if (/Findings: none/.test(stdout)) return 0;
  throw new Error(`no finding count in timeline output:\n${stdout}`);
}

/** Finding count from the `report` stdout line (`… N findings)`). */
function reportFindingCount(stdout: string): number {
  const m = stdout.match(/(\d+) findings\)/);
  if (m === null) throw new Error(`no finding count in report output:\n${stdout}`);
  return Number(m[1]);
}

test('timeline --last 30 agrees with report when the probe loop is outside the slice (F-02 B1)', async (t) => {
  const { store, project } = tempDirs(t);
  await seedEvents(store, crossSliceEvents('b1'));
  const timeline = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(timeline.status, 0, timeline.stderr);
  const report = runCli(['report', '--out', join(project, 'r.html')], { storeDir: store });
  assert.equal(report.status, 0, report.stderr);
  assert.equal(reportFindingCount(report.stdout), 2, report.stdout);
  assert.equal(timelineFindingCount(timeline.stdout), reportFindingCount(report.stdout));
  assert.match(timeline.stdout, /PATH_PROBE_LOOP/);
  assert.match(timeline.stdout, /CD_NOT_PERSISTED/);
});

test('timeline --last 30 agrees with report when the cd pair straddles the slice edge (F-02 B2)', async (t) => {
  const { store, project } = tempDirs(t);
  await seedEvents(store, crossSliceEvents('b2'));
  const timeline = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(timeline.status, 0, timeline.stderr);
  const report = runCli(['report', '--out', join(project, 'r.html')], { storeDir: store });
  assert.equal(report.status, 0, report.stderr);
  assert.equal(reportFindingCount(report.stdout), 1, report.stdout);
  assert.equal(timelineFindingCount(timeline.stdout), reportFindingCount(report.stdout));
  assert.match(timeline.stdout, /CD_NOT_PERSISTED/);
});

// ---------------------------------------------------------------------------
// FIX-06 (P035-T013-FIX-06): `timeline --last N` must not mislabel the
// first sliced row of a group as its anchor. `renderTimeline` used to
// derive group heads from the sliced display list, so cutting the true
// group head made the first surviving event of the group read
// SESSION_ANCHOR / WORKSPACE_START. Anchor labels now come from the
// FULL store; a sliced row shows its incoming transition instead.
// ---------------------------------------------------------------------------

/** Count non-overlapping occurrences of `needle` in `haystack`. */
function countOccurrencesFix06(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return count;
    count += 1;
    from = at + needle.length;
  }
}

/** The EVENT token of the row for `call` (e.g. 'c003') in timeline stdout. */
function timelineEventLabel(stdout: string, call: string): string {
  const line = stdout.split('\n').find((l) => l.includes(call));
  assert.ok(line !== undefined, `no ${call} row in timeline output:\n${stdout}`);
  return (line as string).trim().split(/\s+/).pop() as string;
}

/** Four same-directory events in one session (group head evt_01). */
function fix06SessionEvents(): RunScopeEvent[] {
  const session = 'session_fix06';
  const cwd = '/tmp/runscope-fix06-work';
  return [1, 2, 3, 4].map((n) =>
    makeEvent({
      execution_id: `exec_0${n}`,
      event_id: `evt_0${n}`,
      session_id: session,
      timestamp: `2026-11-29T10:03:1${n}.000Z`,
      cwd,
      cwd_key: cwd,
      command_kind: 'OTHER',
      command_family: 'other',
    }),
  );
}

/** Four same-directory events with no session (one workspace group). */
function fix06WorkspaceEvents(): RunScopeEvent[] {
  const cwd = '/tmp/runscope-fix06-work';
  return [1, 2, 3, 4].map((n) =>
    makeEvent({
      execution_id: `exec_0${n}`,
      event_id: `evt_0${n}`,
      session_id: null,
      timestamp: `2026-11-29T10:03:1${n}.000Z`,
      cwd,
      cwd_key: cwd,
      command_kind: 'OTHER',
      command_family: 'other',
    }),
  );
}

test('timeline --last 2 does not label a sliced session row SESSION_ANCHOR (FIX-06)', async (t) => {
  const { store } = tempDirs(t);
  await seedEvents(store, fix06SessionEvents());
  const sliced = runCli(['timeline', '--last', '2'], { storeDir: store });
  assert.equal(sliced.status, 0, sliced.stderr);
  assert.equal(sliced.stdout.includes('SESSION_ANCHOR'), false, sliced.stdout);
  // evt_03 is mid-group: it shows its incoming transition, not an anchor.
  assert.equal(timelineEventLabel(sliced.stdout, 'c003'), 'SAME_DIR');
  assert.equal(timelineEventLabel(sliced.stdout, 'c004'), 'SAME_DIR');
  assert.equal(timelineFindingCount(sliced.stdout), 0);
});

test('timeline without slicing still labels the true session group head SESSION_ANCHOR (FIX-06)', async (t) => {
  const { store } = tempDirs(t);
  await seedEvents(store, fix06SessionEvents());
  const full = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(full.status, 0, full.stderr);
  assert.equal(countOccurrencesFix06(full.stdout, 'SESSION_ANCHOR'), 1, full.stdout);
  assert.equal(timelineEventLabel(full.stdout, 'c001'), 'SESSION_ANCHOR');
  assert.equal(timelineEventLabel(full.stdout, 'c002'), 'SAME_DIR');
});

test('timeline --last 2 does not label a sliced workspace row WORKSPACE_START (FIX-06)', async (t) => {
  const { store } = tempDirs(t);
  await seedEvents(store, fix06WorkspaceEvents());
  const sliced = runCli(['timeline', '--last', '2'], { storeDir: store });
  assert.equal(sliced.status, 0, sliced.stderr);
  assert.equal(sliced.stdout.includes('WORKSPACE_START'), false, sliced.stdout);
  assert.equal(sliced.stdout.includes('SESSION_ANCHOR'), false, sliced.stdout);
  assert.equal(timelineEventLabel(sliced.stdout, 'c003'), 'SAME_DIR');
  const full = runCli(['timeline', '--last', '30'], { storeDir: store });
  assert.equal(full.status, 0, full.stderr);
  // F-10 alignment: a workspace group's true head is WORKSPACE_START,
  // never SESSION_ANCHOR — in the full view as in the HTML report.
  assert.equal(countOccurrencesFix06(full.stdout, 'WORKSPACE_START'), 1, full.stdout);
  assert.equal(full.stdout.includes('SESSION_ANCHOR'), false, full.stdout);
  assert.equal(timelineEventLabel(full.stdout, 'c001'), 'WORKSPACE_START');
});

// F-05 (P035-T013-FIX-02): the report line must use the singular "session"
// for one session (and the plural for more than one).
test('report uses singular "session" for one session and plural for several (F-05)', async (t) => {
  const { store, project } = tempDirs(t);
  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_01', event_id: 'evt_01', session_id: 'session_single_01' }),
  ]);
  const single = runCli(['report', '--out', join(project, 'r1.html')], { storeDir: store });
  assert.equal(single.status, 0, single.stderr);
  assert.match(single.stdout, /1 session, /);
  assert.equal(single.stdout.includes('1 sessions'), false, single.stdout);

  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_02', event_id: 'evt_02', session_id: 'session_single_02' }),
  ]);
  const plural = runCli(['report', '--out', join(project, 'r2.html')], { storeDir: store });
  assert.equal(plural.status, 0, plural.stderr);
  assert.match(plural.stdout, /2 sessions, /);
});

// ---------------------------------------------------------------------------
// export / prune / data delete
// ---------------------------------------------------------------------------

test('export --redact writes an export with no forbidden fields and redacts the home prefix', async (t) => {
  const { store } = tempDirs(t);
  const home = homedir();
  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_01', event_id: 'evt_01', cwd: home, cwd_key: home }),
  ]);
  const out = join(store, 'export-test.jsonl');
  const result = runCli(['export', '--redact', '--out', out], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Exported 1 events/);
  const text = readFileSync(out, 'utf8');
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.equal(text.includes(`"${field}":`), false, `export leaked ${field}`);
  }
  assert.match(text, /"cwd":"~"/);
});

test('prune --days deletes only expired events', async (t) => {
  const { store } = tempDirs(t);
  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_old', event_id: 'evt_old', timestamp: '2026-10-01T10:00:00.000Z' }),
    makeEvent({ execution_id: 'exec_new', event_id: 'evt_new', timestamp: '2026-11-29T10:00:00.000Z' }),
  ]);
  const result = runCli(['prune', '--days', '30'], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Pruned 1 expired/);
  const remaining = await new JsonlStore(store).readEvents();
  assert.equal(remaining.records.length, 1);
  assert.equal(remaining.records[0]?.event_id, 'evt_new');
});

test('data delete --all refuses without confirmation and deletes with --yes (config kept unless --include-config)', async (t) => {
  const { store } = tempDirs(t);
  await runCli(['init'], { storeDir: store });
  await seedEvents(store, [makeEvent({ execution_id: 'exec_01', event_id: 'evt_01' })]);
  assert.equal(existsSync(join(store, 'events.jsonl')), true);

  // No confirmation: refuse, files intact.
  const refused = runCli(['data', 'delete', '--all'], { storeDir: store, input: '' });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /confirmation missing/);
  assert.equal(existsSync(join(store, 'events.jsonl')), true);

  // --yes: records + index gone, config kept.
  const deleted = runCli(['data', 'delete', '--all', '--yes'], { storeDir: store });
  assert.equal(deleted.status, 0, deleted.stderr);
  assert.equal(existsSync(join(store, 'events.jsonl')), false);
  assert.equal(existsSync(join(store, 'index.json')), false);
  assert.equal(existsSync(join(store, 'config.json')), true);

  // --include-config also removes the config.
  await seedEvents(store, [makeEvent({ execution_id: 'exec_02', event_id: 'evt_02' })]);
  const full = runCli(['data', 'delete', '--all', '--yes', '--include-config'], { storeDir: store });
  assert.equal(full.status, 0, full.stderr);
  assert.equal(existsSync(join(store, 'config.json')), false);
});

// ---------------------------------------------------------------------------
// exec
// ---------------------------------------------------------------------------

test('exec records the real child PID and exit code, and passes a failing exit code through', async (t) => {
  const { store, project } = tempDirs(t);
  await runCli(['init'], { storeDir: store });

  const ok = runCli(['exec', '--cwd', project, '--', 'node', '--version'], { storeDir: store });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /v\d+\.\d+\.\d+/);
  let events = (await new JsonlStore(store).readEvents()).records;
  assert.equal(events.length, 1);
  const first = events[0];
  assert.ok(first !== undefined);
  assert.equal(first.adapter, 'exec');
  assert.equal(typeof first.os_pid, 'number');
  assert.ok((first.os_pid ?? 0) > 0, 'os_pid must be a real child PID');
  assert.notEqual(first.os_pid, process.pid, 'os_pid must not be the CLI process PID');
  assert.equal(first.exit_code, 0);
  assert.equal(first.cwd, project);

  const failing = runCli(['exec', '--cwd', project, '--', 'node', '-e', 'process.exit(3)'], { storeDir: store });
  assert.equal(failing.status, 3, 'failing command exit code must pass through');
  events = (await new JsonlStore(store).readEvents()).records;
  assert.equal(events.length, 2);
  assert.equal(events[1]?.exit_code, 3);
  assert.equal(typeof events[1]?.os_pid, 'number');

  // Unknown command: no event (no real PID exists), non-zero exit.
  const missing = runCli(['exec', '--cwd', project, '--', 'runscope-no-such-binary-xyz'], { storeDir: store });
  assert.notEqual(missing.status, 0);
  assert.equal(missing.status, 127, 'a command that fails to spawn must exit 127');
  assert.match(missing.stderr, /command not found/);
  events = (await new JsonlStore(store).readEvents()).records;
  assert.equal(events.length, 2);
});

// F-07 (P035-T013-FIX-02): a child killed by a signal is NOT "command not
// found" — it returns 128+signal number, names the signal, and (having
// actually started) is still recorded with exit_code null.
test('exec killed by a signal returns 128+signo, names the signal, and records the event (F-07)', async (t) => {
  const { store, project } = tempDirs(t);
  await runCli(['init'], { storeDir: store });
  const killed = runCli(['exec', '--cwd', project, '--', 'sh', '-c', 'kill -TERM $$'], { storeDir: store });
  if (process.platform === 'win32') {
    // Windows has no signals: the MSYS sh dies with the raw wait status
    // 3840 (15 << 8), not 128+15, and no signal name is printed — the
    // CLI records exit_code 3840. Only the platform behaviour is
    // asserted here: the command failed, and the start was recorded.
    assert.notEqual(killed.status, 0);
  } else {
    assert.equal(killed.status, 143, `expected 128+15 for SIGTERM, stderr: ${killed.stderr}`);
    assert.match(killed.stderr, /SIGTERM/);
  }
  assert.equal(killed.stderr.includes('command not found'), false, killed.stderr);
  const events = (await new JsonlStore(store).readEvents()).records;
  assert.equal(events.length, 1, 'a started-then-signalled command must still be recorded');
  if (process.platform !== 'win32') {
    assert.equal(events[0]?.exit_code, null);
  }
  assert.equal(typeof events[0]?.os_pid, 'number');
  assert.ok((events[0]?.os_pid ?? 0) > 0, 'os_pid must be the real child PID');
  assert.notEqual(events[0]?.os_pid, process.pid);
});

// ---------------------------------------------------------------------------
// usage (report is implemented by T011; its behaviour is covered in
// tests/integration/report.test.ts — here it only needs to succeed)
// ---------------------------------------------------------------------------

test('unknown command and missing arguments exit non-zero with usage', async (t) => {
  const { store, project } = tempDirs(t);
  const unknown = runCli(['frobnicate'], { storeDir: store });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /unknown command/);

  const noArgs = runCli([], { storeDir: store });
  assert.notEqual(noArgs.status, 0);
  assert.match(noArgs.stderr, /no command given/);

  const report = runCli(['report', '--out', join(project, 'r.html')], { storeDir: store });
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /Report written to/);
  assert.equal(existsSync(join(project, 'r.html')), true);

  const execNoCwd = runCli(['exec', '--', 'node', '--version'], { storeDir: store });
  assert.notEqual(execNoCwd.status, 0);
  assert.match(execNoCwd.stderr, /requires --cwd/);
});

// ---------------------------------------------------------------------------
// Windows path logic via platform options (filesystem: WINDOWS_NOT_TESTED)
// ---------------------------------------------------------------------------

test('Windows path logic via platform options: store dir and cwd key', () => {
  assert.equal(
    resolveStoreDir({
      platform: 'win32',
      env: { LOCALAPPDATA: 'C:\\Users\\sam\\AppData\\Local' },
      homeDir: 'C:\\Users\\sam',
    }),
    'C:\\Users\\sam\\AppData\\Local\\RunScope',
  );
  assert.equal(
    resolveStoreDir({ platform: 'win32', env: {}, homeDir: 'C:\\Users\\sam' }),
    'C:\\Users\\sam\\AppData\\Local\\RunScope',
  );
  assert.equal(makeCwdKey('C:\\Repo\\Web', 'win32'), makeCwdKey('c:\\repo\\web', 'win32'));
  assert.notEqual(makeCwdKey('/Repo/Web', 'posix'), makeCwdKey('/repo/web', 'posix'));
});

// ---------------------------------------------------------------------------
// T013-FIX-01: findLatestBackup backslash basename (F-01) + config
// analysis thresholds reach report/timeline (F-08)
// ---------------------------------------------------------------------------

test('findLatestBackup: backslash separators in the path still yield the right basename (F-01)', async (t) => {
  const { store } = tempDirs(t);
  const backupName = 'hooks.json.runscope-bak-20261130000000';
  if (process.platform === 'win32') {
    // On Windows the joined path's dirname must really exist: build the
    // backslash-separated path under a real subdirectory and put the
    // backup there. (The POSIX construction below puts the backslashes
    // in a single filename, whose dirname does not exist on Windows,
    // so the lookup returns null before the basename split is reached.)
    const weirdDir = join(store, 'weird', 'path');
    mkdirSync(weirdDir, { recursive: true });
    writeFileSync(join(weirdDir, backupName), '{}');
    const found = await findLatestBackup(join(weirdDir, 'hooks.json'));
    assert.equal(found, join(weirdDir, backupName));
    return;
  }
  writeFileSync(join(store, backupName), '{}');
  // A Windows-style path whose directory part is a real POSIX dir: the
  // pre-fix `split('/')` basename is the whole `weird\path\hooks.json`
  // and matches no backup; the fix splits on both separators.
  const found = await findLatestBackup(join(store, 'weird\\path\\hooks.json'));
  assert.equal(found, join(store, backupName));
});

test('report: config analysis.probe_loop_min_count is honoured (F-08)', async (t) => {
  const { store, project } = tempDirs(t);
  const session = 'session_f08_01';
  const base = '/tmp/runscope-t013-fix01-work';
  await seedEvents(store, [
    makeEvent({ execution_id: 'exec_01', event_id: 'evt_01', session_id: session, timestamp: '2026-11-29T10:03:24.000Z', cwd: base, cwd_key: base, command_kind: 'PATH_PROBE', command_family: 'pwd' }),
    makeEvent({ execution_id: 'exec_02', event_id: 'evt_02', session_id: session, timestamp: '2026-11-29T10:03:26.000Z', cwd: base, cwd_key: base, command_kind: 'PATH_PROBE', command_family: 'pwd' }),
  ]);
  // Two probes: below the frozen default (3), so the default config
  // reports no finding.
  const before = runCli(['report', '--out', join(project, 'r0.html')], { storeDir: store });
  assert.equal(before.status, 0, before.stderr);
  assert.match(before.stdout, /0 findings/);

  // Tighten the threshold in the stored config: the same two probes
  // must now report one PATH_PROBE_LOOP finding.
  const storeHandle = new JsonlStore(store);
  const tightened = createDefaultConfig();
  tightened.analysis.probe_loop_min_count = 2;
  await storeHandle.saveConfig(tightened);
  const after = runCli(['report', '--out', join(project, 'r1.html')], { storeDir: store });
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stdout, /1 findings/);
  assert.match(readFileSync(join(project, 'r1.html'), 'utf8'), /PATH_PROBE_LOOP/);
});
