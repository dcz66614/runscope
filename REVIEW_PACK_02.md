# P035 RunScope — 终审源码审查包第 2 部分（REVIEW_PACK_02.md）

> 本文件是终审第 3 轮的真实源码审查包（不是草稿结构）。终审在同一立项对话提交，只有 `FINAL_VERDICT: PASS` 才能发布；每条 GPT 消息末尾按工厂规则附加 Drive 插件尾句。

## 1. 包说明

- 版本：`0.1.0`，状态：`RC`（发布候选），最终冻结 **rc4**；冻结基线 `5f0d924`；内容冻结 commit 与打包 commit 见 `REVIEW_INDEX.md` §1 与 §10。
- 本包覆盖 `RELEASE_MANIFEST.json` 的 30 个源码文件中的 第 16–30 个（另一半见 `REVIEW_PACK_01.md`）；两部分合计 30/30，与 manifest 的 `source_file_count` 一致。
- 每个文件：完整源码 + 路径 + SHA-256 + 字节数，以 `--- START FILE: <path> ---` / `--- END FILE: <path> ---` 标明边界。源码块用 4 反引号围栏（当前 30 个源码文件均不含 3 反引号围栏）。
- 核对方法：按路径取文件算 SHA-256，与本包及 `RELEASE_MANIFEST.json` 所列逐项比对；或解包 `release/runscope-0.1.0-rc4.zip` 后 `sha256sum -c SHA256SUMS`（包内校验和全过）。源码树指纹 `git ls-files -s src tests integrations | sha256sum` = `8dfc39f86b0b1965a2083d96ae9c95e1929998e767851f45d634c618c7980cf5`。
- R2 旧包 `REVIEW_PACK_01.md` / `REVIEW_PACK_02.md`（41 个文件，含已删除的 OpenCode 适配器）已被本文件取代；R2 裁决的 P1-R1-02 与 FIX-R2-03 移出决定的状态见 `REVIEW_INDEX.md` §3 与 §10、`LIMITATIONS.md` §2、规格修订 `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`。

## 2. 文件清单（本部分）

| # | 路径 | SHA-256 | 字节 |
|---|---|---|---|
| 16 | `tests/integration/cli.test.ts` | `4e2e509374bd8455a8d9e56c5092b04e03ba19827219f62cece00d8713b87854` | 40465 |
| 17 | `tests/integration/report.test.ts` | `9dfd35c1998e37c8e1cdec1f0929a730faf439cda100f4cb444c456347c09ac2` | 19691 |
| 18 | `tests/integration/trace-suite.test.ts` | `72fa650a34748d6a2209a1547ea5178ae5001a55b7c35e882c827396b1a936eb` | 11315 |
| 19 | `tests/oracle/oracle.test.ts` | `e52dc77e380bce0cd86421fcaf2262b41ca2a8636e7107522533b99f37488e5b` | 5171 |
| 20 | `tests/oracle/oracle.ts` | `0cbf704a0fcd8aa9227b50f9dc5db08fb81c32588eaf6b27a1429a88a53bb6cd` | 11818 |
| 21 | `tests/unit/analyzer.test.ts` | `2f682a402dc0f4993de0569db8509abb8785821711b5a1cf7c9369af5fecc115` | 25480 |
| 22 | `tests/unit/codex-adapter.test.ts` | `cb64bccae4e5d550f92fac83757f94cff68b04f3b76cef92ed4fe5551fda9eb2` | 27596 |
| 23 | `tests/unit/command-classifier.test.ts` | `4b9cc0fee3602663ec2c549337a99c1fe3fba00906498de019b2bd748024e039` | 12480 |
| 24 | `tests/unit/path-normalize.test.ts` | `5980d72d462b83e6b6d599816163c74e63afc655fa2204385e325e279880021e` | 10752 |
| 25 | `tests/unit/privacy.test.ts` | `aae68061719f483c8fd89e9a193582f1772a808c8103a29d57455d096f5112ea` | 11224 |
| 26 | `tests/unit/repo-root.test.ts` | `dbbb9375c3a1cab036ecc06957eee578bdb2f7f1bd6da72d372d952f889c93af` | 15558 |
| 27 | `tests/unit/schema.test.ts` | `6733e6f4d1fcb9a598eef45acde8e7859c43f1180bbf5f6cde7f2501e6799457` | 14987 |
| 28 | `tests/unit/store.test.ts` | `a51fc9d27be71a7a1291ce94ff7af4b19b9f7349146418b773448928808943c6` | 39347 |
| 29 | `tests/unit/transition.test.ts` | `1e0a2f697c6e5320657040f5690adf884f1ec95da33d753299850cbcc285853d` | 7276 |
| 30 | `tests/unit/windows-paths.test.ts` | `9967807cab30ef7f1445d1124e4c5eef407111f8938818823e0fee9bb6af8ecf` | 8720 |

## 3. 完整源码

### 16. `tests/integration/cli.test.ts`

- SHA-256：`4e2e509374bd8455a8d9e56c5092b04e03ba19827219f62cece00d8713b87854`
- 字节：40465

--- START FILE: tests/integration/cli.test.ts (SHA-256: 4e2e509374bd8455a8d9e56c5092b04e03ba19827219f62cece00d8713b87854) ---
````typescript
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
import { findLatestBackup } from '../../src/cli.ts';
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
  assert.match(preBash.hooks[1]?.command ?? '', /adapters\/codex\.ts/);
  assert.equal(merged.hooks['PreToolUse']?.length, 2); // OtherTool group kept
  assert.equal(merged.hooks['PostToolUse']?.length, 1);
  assert.match(merged.hooks['PostToolUse']?.[0]?.hooks[0]?.command ?? '', /adapters\/codex\.ts/);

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
  assert.equal(killed.status, 143, `expected 128+15 for SIGTERM, stderr: ${killed.stderr}`);
  assert.match(killed.stderr, /SIGTERM/);
  assert.equal(killed.stderr.includes('command not found'), false, killed.stderr);
  const events = (await new JsonlStore(store).readEvents()).records;
  assert.equal(events.length, 1, 'a started-then-signalled command must still be recorded');
  assert.equal(events[0]?.exit_code, null);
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
````
--- END FILE: tests/integration/cli.test.ts ---

### 17. `tests/integration/report.test.ts`

- SHA-256：`9dfd35c1998e37c8e1cdec1f0929a730faf439cda100f4cb444c456347c09ac2`
- 字节：19691

--- START FILE: tests/integration/report.test.ts (SHA-256: 9dfd35c1998e37c8e1cdec1f0929a730faf439cda100f4cb444c456347c09ac2) ---
````typescript
/**
 * P035-T011 static HTML report smoke tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run: `node --test tests/integration/report.test.ts` or `npm test` (whole suite).
 *
 * Coverage contract (task card P035-T011, PROJECT_BOOK §5.4, §3.5, §7, FR-09):
 * - Pure generator: summary counts (events / sessions / findings / time
 *   range), rule text with the frozen RULES thresholds (3 probes, 90s),
 *   timeline rows carry event_id + time + session + cwd + transition +
 *   command_kind, finding cards carry rule_id + severity + message +
 *   witness event ids + key evidence values.
 * - Normal directory changes (DESCENDANT / ANCHOR_RETURN / SIBLING /
 *   SAME_DIR) are never styled as faults: their timeline rows carry no
 *   `error` / `red` class marker and the stylesheet defines no red colour.
 * - Offline: the generated file is a single static file with ZERO remote
 *   resources — byte-scan asserts 0 occurrences of `http://`,
 *   `https://`, `<link` and `<script` (zero JS at all).
 * - Privacy: home prefix redacted to `~` (same rule as `export
 *   --redact`); every dynamic field HTML-escaped (a cwd carrying a
 *   `<script>` payload is emitted escaped, never as live markup); no
 *   forbidden persisted field name appears in the output.
 * - CLI: `runscope report --out <path>` reads the store, runs the
 *   frozen analyzer and writes a real report (exit 0, stdout names the
 *   path and counts); an empty store still yields a valid report with
 *   a "No events" summary and exit 0; the default `--out` is
 *   `./runscope-report.html`; an unwritable output path exits non-zero
 *   with an error instead of silently succeeding.
 * - Determinism: the same fixed input + fixed `generatedAt` renders
 *   byte-identical HTML twice.
 *
 * Every test uses fresh `fs.mkdtemp` directories in the system temp
 * area and removes them afterwards — no test ever writes into the repo
 * or the user's real home / store directory. All ids, timestamps and
 * paths in the fixture are fixed synthetic values.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import { RULES } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { JsonlStore } from '../../src/store/jsonl.ts';
import {
  escapeHtml,
  generateHtmlReport,
  redactHomePath,
} from '../../src/report/html.ts';

const REPO_ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const CLI_PATH = join(REPO_ROOT, 'src', 'cli.ts');
const FIXTURE_PATH = join(
  REPO_ROOT,
  'tests',
  'fixtures',
  'report',
  'events.json',
);
const FIXTURE_HOME = '/home/testuser';
const FIXED_GENERATED_AT = '2026-11-29T12:00:00.000Z';

interface FixtureFile {
  events: RunScopeEvent[];
  home_dir_for_redaction: string;
}

function loadFixture(): RunScopeEvent[] {
  const parsed = JSON.parse(
    readFileSync(FIXTURE_PATH, 'utf8'),
  ) as FixtureFile;
  assert.equal(parsed.home_dir_for_redaction, FIXTURE_HOME);
  return parsed.events;
}

/** Render the fixture through the frozen analyzer + the report generator. */
function renderFixture(): string {
  const events = loadFixture();
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 2);
  return generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
}

/** Count non-overlapping occurrences of `needle` in `haystack`. */
function countOccurrences(haystack: string, needle: string): number {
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

/** All `<tr ...>...</tr>` timeline rows (the table body), in order. */
function timelineRows(html: string): string[] {
  const body = html.split('<tbody>')[1]?.split('</tbody>')[0] ?? '';
  return body.split('</tr>').slice(0, -1);
}

/** The `class="..."` value of one row, or null when the row has none. */
function rowClass(row: string): string | null {
  const match = /class="([^"]*)"/.exec(row);
  return match === null ? null : (match[1] as string);
}

test('summary, rules, timeline and findings explain the fixture', () => {
  const html = renderFixture();
  // Summary counts.
  assert.match(html, /<dt>Events<\/dt><dd>10<\/dd>/);
  assert.match(html, /<dt>Sessions<\/dt><dd>1<\/dd>/);
  assert.match(html, /<dt>Findings<\/dt><dd>2<\/dd>/);
  assert.match(
    html,
    /2026-11-29T10:00:00\.000Z — 2026-11-29T10:00:18\.000Z/,
  );
  // Rules section: both rule ids, thresholds read from the frozen RULES.
  assert.match(html, /CD_NOT_PERSISTED/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.match(
    html,
    new RegExp(`at least ${RULES.PATH_PROBE_LOOP.min_consecutive_probes} consecutive path-probe calls`),
  );
  assert.match(
    html,
    new RegExp(`at most ${RULES.PATH_PROBE_LOOP.max_window_seconds} seconds`),
  );
  assert.match(html, /A path transition is a fact, not a fault/);
  // Timeline rows carry every required column for every fixture event.
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  for (const event of loadFixture()) {
    assert.ok(
      rows.some((row) => row.includes(event.event_id)),
      `timeline must list ${event.event_id}`,
    );
  }
  assert.ok(rows[6]?.includes('DESCENDANT')); // rep_e07: monorepo -> apps/web
  assert.ok(rows[7]?.includes('ANCHOR_RETURN')); // rep_e08: back to anchor
  assert.ok(rows[0]?.includes('SESSION_ANCHOR'));
  assert.ok(rows[3]?.includes('PATH_PROBE'));
  // Finding cards: rule, severity, message, witness ids, key evidence.
  assert.match(html, /CD_NOT_PERSISTED/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.match(html, /<span class="severity">warning<\/span>/);
  assert.match(html, /rep_e02/);
  assert.match(html, /rep_e03/);
  assert.match(html, /rep_e04/);
  assert.match(html, /rep_e06/);
  assert.match(html, /<th scope="row">probe_count<\/th><td>3<\/td>/);
  assert.match(html, /<th scope="row">window_seconds<\/th><td>4<\/td>/);
  assert.match(html, /<th scope="row">same_cwd<\/th><td>true<\/td>/);
  assert.match(html, /<th scope="row">base_cwd<\/th><td>~\/work\/monorepo<\/td>/);
  // Limitations section (live hook, workspace-level, Windows).
  assert.match(html, /Live-hook behaviour was not verified/);
  assert.match(html, /never produce a session-level finding/);
  assert.match(html, /Windows was not tested/);
});

/** Clone a fixture event with field overrides (synthetic ids kept fixed). */
function cloneEvent(
  base: RunScopeEvent,
  overrides: Partial<RunScopeEvent>,
): RunScopeEvent {
  return { ...base, ...overrides };
}

/** The transition cell (6th `<td>`) of one timeline row. */
function transitionCell(row: string): string {
  const cells = row.split('</td>').slice(0, -1);
  return cells[5]?.replace(/<td>/, '') ?? '';
}

test('fixture: workspace-only event row is WORKSPACE_START, not SESSION_ANCHOR (F-10)', () => {
  const html = renderFixture();
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  // rep_e10 is the only event of workspace group workspace_02: its
  // row must be labelled as a workspace start, never a session anchor.
  const last = rows[9] as string;
  assert.ok(last.includes('rep_e10'));
  assert.equal(transitionCell(last), 'WORKSPACE_START');
  assert.ok(!last.includes('SESSION_ANCHOR'));
  // Exactly one SESSION_ANCHOR in the whole report: the session
  // group's first event (rep_e01).
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 1);
});

test('timeline anchor is per-group: workspace-only batch starts with WORKSPACE_START (F-10)', () => {
  const base = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const events = [
    cloneEvent(base, {
      event_id: 'ws_e01',
      execution_id: 'exec_ws_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
      cwd: '/home/testuser/work/a',
      cwd_key: '/home/testuser/work/a',
    }),
    cloneEvent(base, {
      event_id: 'ws_e02',
      execution_id: 'exec_ws_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
      cwd: '/home/testuser/work/b',
      cwd_key: '/home/testuser/work/b',
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 2);
  assert.equal(transitionCell(rows[0] as string), 'WORKSPACE_START');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 0);
});

test('timeline anchor is per-group: ungrouped batch starts with RECORDED (F-10)', () => {
  const base = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const ungrouped: Partial<RunScopeEvent> = {
    session_id: null,
    session_quality: 'unknown',
    workspace_id: null,
  };
  const events = [
    cloneEvent(base, {
      ...ungrouped,
      event_id: 'ug_e01',
      execution_id: 'exec_ug_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
    }),
    cloneEvent(base, {
      ...ungrouped,
      event_id: 'ug_e02',
      execution_id: 'exec_ug_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 2);
  // Ungrouped events have no group and no transition: plain RECORDED.
  assert.equal(transitionCell(rows[0] as string), 'RECORDED');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 0);
});

test('timeline anchor is per-group: session anchor follows its group, not row 0 (F-10)', () => {
  const wsBase = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const sessBase = loadFixture()[0] as RunScopeEvent; // rep_e01, session
  const events = [
    cloneEvent(wsBase, {
      event_id: 'mix_e01',
      execution_id: 'exec_mix_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
    }),
    cloneEvent(sessBase, {
      event_id: 'mix_e02',
      execution_id: 'exec_mix_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
    }),
    cloneEvent(sessBase, {
      event_id: 'mix_e03',
      execution_id: 'exec_mix_03',
      timestamp: '2026-11-29T11:00:04.000Z',
      sequence: 3,
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 3);
  // Row 0 is the workspace group's first event, not a session anchor.
  assert.equal(transitionCell(rows[0] as string), 'WORKSPACE_START');
  // The session group's first event is row 1 — it carries the anchor.
  assert.equal(transitionCell(rows[1] as string), 'SESSION_ANCHOR');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 1);
});

test('normal directory changes are never styled as faults', () => {
  const html = renderFixture();
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  for (const row of rows) {
    const cls = rowClass(row);
    assert.ok(cls !== null, 'every timeline row carries a class');
    assert.ok(
      !/\berror\b/.test(cls as string) && !/\bred\b/.test(cls as string),
      `normal row must not carry an error/red class marker: ${cls}`,
    );
  }
  // The descendant / anchor-return rows are plain neutral rows.
  assert.equal(rowClass(rows[6] as string), 'timeline-row');
  assert.equal(rowClass(rows[7] as string), 'timeline-row');
  // Witness rows get the (amber) finding marker, never an error marker.
  assert.equal(rowClass(rows[3] as string), 'timeline-row timeline-row--finding');
  // The stylesheet defines no red colour at all.
  const style = html.split('<style>')[1]?.split('</style>')[0] ?? '';
  assert.equal(countOccurrences(style.toLowerCase(), 'red'), 0);
  assert.equal(countOccurrences(style, '#f00'), 0);
  assert.equal(countOccurrences(style, '#ff0000'), 0);
});

test('offline: zero remote resources and zero JavaScript', () => {
  const html = renderFixture();
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<link'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
  assert.equal(countOccurrences(html, '<script src'), 0);
  assert.equal(countOccurrences(html, 'src='), 0);
  assert.equal(countOccurrences(html, 'href='), 0);
  assert.match(html, /<style>/);
  assert.match(html, /no network requests, no external styles, no scripts/);
});

test('privacy: home redacted, dynamic fields escaped, no forbidden fields', () => {
  const html = renderFixture();
  // Home prefix replaced with `~` everywhere; the real home never appears.
  assert.equal(countOccurrences(html, '/home/testuser'), 0);
  assert.match(html, /~\/work\/monorepo/);
  // The injection payload in rep_e09's cwd is escaped, never live markup.
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(countOccurrences(html, '<script>alert'), 0);
  assert.equal(countOccurrences(html, '<script>'), 0);
  // No forbidden persisted field name appears anywhere in the report.
  for (const field of ['command_text', 'stdout', 'stderr', 'transcript']) {
    assert.equal(countOccurrences(html, field), 0, field);
  }
  // Helpers behave the same in isolation.
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(redactHomePath('/home/testuser/work', FIXTURE_HOME), '~/work');
  assert.equal(redactHomePath('/home/testuser', FIXTURE_HOME), '~');
  assert.equal(redactHomePath('/elsewhere', FIXTURE_HOME), '/elsewhere');
  assert.equal(redactHomePath(null, FIXTURE_HOME), null);
});

test('determinism: same fixed input renders byte-identical HTML', () => {
  const first = renderFixture();
  const second = renderFixture();
  assert.equal(first, second);
});

test('empty input renders a valid report with a no-events summary', () => {
  const html = generateHtmlReport([], { transitions: [], findings: [] }, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  assert.match(html, /<dt>Events<\/dt><dd>0<\/dd>/);
  assert.match(html, /<dt>Findings<\/dt><dd>0<\/dd>/);
  assert.match(html, /No events recorded yet/);
  assert.match(html, /No findings/);
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
});

// ---------------------------------------------------------------------------
// CLI wiring
// ---------------------------------------------------------------------------

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runCli(
  args: string[],
  options: { storeDir?: string; cwd?: string; env?: NodeJS.ProcessEnv } = {},
): CliResult {
  const env: NodeJS.ProcessEnv = { ...process.env, ...(options.env ?? {}) };
  if (options.storeDir !== undefined) env['RUNSCOPE_STORE_DIR'] = options.storeDir;
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: options.cwd ?? process.cwd(),
    env,
    encoding: 'utf8',
    input: '',
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

async function seedStore(storeDir: string): Promise<void> {
  const store = new JsonlStore(storeDir);
  for (const event of loadFixture()) {
    await store.appendEvent(event);
  }
}

test('cli report writes a real report from the store and prints path + counts', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-store-'));
  const outDir = mkdtempSync(join(tmpdir(), 'runscope-t011-out-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  });
  await seedStore(store);
  const outPath = join(outDir, 'report.html');
  const result = runCli(['report', '--out', outPath], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Report written to/);
  assert.match(result.stdout, /10 events, 1 session, 2 findings/);
  assert.ok(existsSync(outPath));
  const html = readFileSync(outPath, 'utf8');
  assert.match(html, /rep_e04/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
  // The stored home path is the fixture's synthetic home, not the real
  // one — the CLI redacts against the real homedir, so the fixture
  // path is shown as-is; assert the report at least contains the events.
  assert.match(html, /\/home\/testuser\/work\/monorepo/);
});

test('cli report on an empty store exits 0 with a no-events report', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-empty-'));
  const outDir = mkdtempSync(join(tmpdir(), 'runscope-t011-empty-out-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  });
  const outPath = join(outDir, 'empty.html');
  const result = runCli(['report', '--out', outPath], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /0 events, 0 sessions, 0 findings/);
  assert.match(readFileSync(outPath, 'utf8'), /No events recorded yet/);
});

test('cli report defaults to ./runscope-report.html in the working directory', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-def-'));
  const work = mkdtempSync(join(tmpdir(), 'runscope-t011-def-work-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  });
  await seedStore(store);
  const result = runCli(['report'], { storeDir: store, cwd: work });
  assert.equal(result.status, 0, result.stderr);
  const outPath = join(work, 'runscope-report.html');
  assert.ok(existsSync(outPath));
  assert.match(readFileSync(outPath, 'utf8'), /RunScope trajectory report/);
});

test('cli report fails non-zero when the output file cannot be written', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-fail-'));
  const blocker = mkdtempSync(join(tmpdir(), 'runscope-t011-blocker-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(blocker, { recursive: true, force: true });
  });
  await seedStore(store);
  // The output path's parent is an existing FILE, so no directory can
  // be created under it and the write must fail loudly.
  const blockerFile = join(blocker, 'not-a-dir');
  writeFileSync(blockerFile, 'x', 'utf8');
  const result = runCli(['report', '--out', join(blockerFile, 'report.html')], {
    storeDir: store,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /report: failed to write/);
  assert.equal(existsSync(join(blockerFile, 'report.html')), false);
});
````
--- END FILE: tests/integration/report.test.ts ---

### 18. `tests/integration/trace-suite.test.ts`

- SHA-256：`72fa650a34748d6a2209a1547ea5178ae5001a55b7c35e882c827396b1a936eb`
- 字节：11315

--- START FILE: tests/integration/trace-suite.test.ts (SHA-256: 72fa650a34748d6a2209a1547ea5178ae5001a55b7c35e882c827396b1a936eb) ---
````typescript
/**
 * P035-T007 trace-suite tests.
 *
 * Loads the 40 fixed fixtures in `fixtures/traces/**`, runs the
 * PRODUCTION analyzer (`src/core/analyzer.ts`) on each, and checks it
 * against both the fixture manifest and the independent oracle
 * (`tests/oracle/oracle.ts`). Also covers the suite-level requirements
 * from the T007 card:
 * - every abnormal trace hits its expected rule (or, for the
 *   repo-switch / anchor-return groups, its expected transition
 *   sequence with no session-level finding);
 * - normal traces produce zero warnings;
 * - a missing session id never produces a cross-stream false positive
 *   (fixtures n-16/n-17 plus the interleaved-sessions test below);
 * - a single legitimate check in one cwd does not alert;
 * - `command_text` / output / environment never appear in a persisted
 *   file (fixtures are scanned, and events are written to a JSONL file
 *   in a temporary directory and scanned there — this card writes
 *   nothing to the repo itself).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_SCHEMA, FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import { predictOracle } from '../oracle/oracle.ts';
import {
  loadTraces,
  normalizeFinding,
  sortFindings,
  tracesDir,
} from '../fixture-loader.ts';
import type {
  NormalizedFinding,
  TraceFixture,
} from '../fixture-loader.ts';

/** Findings match when rule, witness ids and manifest evidence agree. */
function findingsMatch(
  actual: NormalizedFinding[],
  expected: NormalizedFinding[],
  traceId: string,
): void {
  const got = sortFindings(actual);
  const want = sortFindings(expected);
  assert.equal(
    got.length,
    want.length,
    `${traceId}: finding count ${got.length} != expected ${want.length} ` +
      `(actual ${JSON.stringify(got)}, expected ${JSON.stringify(want)})`,
  );
  for (let i = 0; i < want.length; i += 1) {
    const g = got[i];
    const w = want[i];
    assert.ok(g !== undefined && w !== undefined);
    assert.equal(g.rule_id, w.rule_id, `${traceId}: rule_id`);
    assert.deepEqual(g.event_ids, w.event_ids, `${traceId}: event_ids`);
    for (const [key, value] of Object.entries(w.evidence)) {
      assert.deepEqual(
        g.evidence[key],
        value,
        `${traceId}: evidence.${key} for ${w.rule_id}`,
      );
    }
  }
}

/** Run production + oracle on one fixture and check both vs manifest. */
function checkTrace(fixture: TraceFixture): {
  productionHit: boolean;
  productionFalsePositive: boolean;
} {
  const options = {
    platform: fixture.platform,
    workspaceRoot: fixture.workspace_root,
  };
  const production = analyzeEvents(fixture.events, options);
  const oracle = predictOracle(fixture.events, options);

  assert.deepEqual(
    production.transitions.map((t) => t.transition),
    fixture.expected_transitions,
    `${fixture.trace_id}: production transitions differ from manifest`,
  );
  findingsMatch(
    production.findings.map((finding) => normalizeFinding(finding)),
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
    `${fixture.trace_id} (production)`,
  );
  assert.deepEqual(
    oracle.transitions,
    fixture.expected_transitions,
    `${fixture.trace_id}: oracle transitions differ from manifest`,
  );
  findingsMatch(
    oracle.findings.map((finding) => normalizeFinding(finding)),
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
    `${fixture.trace_id} (oracle)`,
  );

  // Production and oracle must agree with each other, not just with
  // the manifest (a manifest error would otherwise hide a divergence).
  assert.deepEqual(
    sortFindings(
      production.findings.map((finding) => normalizeFinding(finding)),
    ),
    sortFindings(
      oracle.findings.map((finding) => normalizeFinding(finding)),
    ),
    `${fixture.trace_id}: production and oracle disagree`,
  );
  assert.deepEqual(
    production.transitions.map((t) => t.transition),
    oracle.transitions,
    `${fixture.trace_id}: production and oracle transitions disagree`,
  );

  const expected = fixture.expected_findings.map((finding) =>
    normalizeFinding(finding),
  );
  const productionHit =
    production.findings.length === expected.length &&
    production.transitions.map((t) => t.transition).join(',') ===
      fixture.expected_transitions.join(',');
  const productionFalsePositive =
    fixture.kind === 'normal' &&
    production.findings.some((finding) => finding.severity === 'warning');
  return { productionHit, productionFalsePositive };
}

const traces = loadTraces();

test('trace suite: 40 fixed fixtures load (20 abnormal + 20 normal)', () => {
  assert.equal(traces.length, 40);
  assert.equal(
    traces.filter((trace) => trace.kind === 'abnormal').length,
    20,
  );
  assert.equal(
    traces.filter((trace) => trace.kind === 'normal').length,
    20,
  );
});

for (const fixture of traces) {
  test(`trace ${fixture.trace_id} [${fixture.kind}/${fixture.category}]`, () => {
    checkTrace(fixture);
  });
}

test('trace suite: confusion matrix meets the acceptance thresholds', () => {
  let abnormalHits = 0;
  let normalFalsePositives = 0;
  const missed: string[] = [];
  const falsePositiveTraces: string[] = [];
  for (const fixture of traces) {
    const { productionHit, productionFalsePositive } = checkTrace(fixture);
    if (fixture.kind === 'abnormal') {
      if (productionHit) {
        abnormalHits += 1;
      } else {
        missed.push(fixture.trace_id);
      }
    } else if (productionFalsePositive) {
      normalFalsePositives += 1;
      falsePositiveTraces.push(fixture.trace_id);
    }
  }
  // eslint-disable-next-line no-console
  console.log(
    `T007 confusion matrix: abnormal ${abnormalHits}/20 hit, ` +
      `normal ${normalFalsePositives}/20 false positives, ` +
      `missed=[${missed.join(',') || 'NONE'}], ` +
      `false-positives=[${falsePositiveTraces.join(',') || 'NONE'}]`,
  );
  assert.ok(
    abnormalHits >= 19,
    `abnormal hit rate ${abnormalHits}/20 is below the 19/20 threshold (missed: ${missed.join(',')})`,
  );
  assert.equal(
    normalFalsePositives,
    0,
    `normal false positives: ${falsePositiveTraces.join(',')}`,
  );
});

// ---------------------------------------------------------------------------
// Extra suite-level requirements (not covered by a single fixture)
// ---------------------------------------------------------------------------

let inlineSeq = 0;

/** Minimal inline event for the extra tests below (fixed timestamps). */
function inlineEvent(
  overrides: Partial<RunScopeEvent> & { timestamp: string },
): RunScopeEvent {
  inlineSeq += 1;
  const { timestamp, ...rest } = overrides;
  return {
    schema: EVENT_SCHEMA,
    event_id: `inline_e${String(inlineSeq).padStart(2, '0')}`,
    timestamp,
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_inline',
    session_quality: 'exact',
    tool_call_id: null,
    execution_id: `exec_inline_${inlineSeq}`,
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: 0,
    duration_ms: 5,
    sequence: inlineSeq,
    ...rest,
  };
}

test('no cross-stream false positive: probes split across two sessions do not combine', () => {
  // Two sessions, two probes each, interleaved in time, same cwd.
  // Neither session reaches the 3-probe minimum, so no finding may fire.
  const base = '2026-11-29T10:00:';
  const events: RunScopeEvent[] = [
    inlineEvent({
      timestamp: `${base}00.000Z`,
      session_id: 'session_A',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
    inlineEvent({
      timestamp: `${base}01.000Z`,
      session_id: 'session_B',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
    inlineEvent({
      timestamp: `${base}02.000Z`,
      session_id: 'session_A',
      command_kind: 'PATH_PROBE',
      command_family: 'ls',
    }),
    inlineEvent({
      timestamp: `${base}03.000Z`,
      session_id: 'session_B',
      command_kind: 'PATH_PROBE',
      command_family: 'ls',
    }),
  ];
  const { findings } = analyzeEvents(events);
  assert.deepEqual(findings, []);
  const oracle = predictOracle(events);
  assert.deepEqual(oracle.findings, []);
});

test('no cross-stream false positive: session id missing, probes share one workspace', () => {
  // Same shape as fixture n-16, built inline: three probes, no session.
  const base = '2026-11-29T10:00:';
  const events: RunScopeEvent[] = [0, 2, 4].map((sec, i) =>
    inlineEvent({
      timestamp: `${base}0${sec}.000Z`,
      session_id: null,
      session_quality: 'unknown',
      command_kind: i === 0 ? 'OTHER' : 'PATH_PROBE',
      command_family: i === 0 ? 'other' : 'pwd',
    }),
  );
  const { findings } = analyzeEvents(events);
  assert.deepEqual(findings, []);
});

test('single legitimate check in one cwd does not alert', () => {
  const events: RunScopeEvent[] = [
    inlineEvent({
      timestamp: '2026-11-29T10:00:00.000Z',
      command_kind: 'OTHER',
      command_family: 'other',
    }),
    inlineEvent({
      timestamp: '2026-11-29T10:00:03.000Z',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
  ];
  const { findings, transitions } = analyzeEvents(events);
  assert.deepEqual(findings, []);
  assert.deepEqual(
    transitions.map((t) => t.transition),
    ['SAME_DIR'],
  );
});

test('privacy: no forbidden field appears in any fixture file', () => {
  const dir = tracesDir();
  const pattern = new RegExp(
    `"(${FORBIDDEN_PERSISTED_FIELDS.join('|')})"\\s*:`,
  );
  for (const sub of ['abnormal', 'normal']) {
    for (const name of readdirSync(join(dir, sub))) {
      const text = readFileSync(join(dir, sub, name), 'utf8');
      assert.ok(
        !pattern.test(text),
        `${sub}/${name} contains a forbidden persisted field`,
      );
    }
  }
});

test('privacy: events written to a temp-dir JSONL file contain no forbidden fields', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'runscope-t007-'));
  try {
    const lines = traces.flatMap((fixture) =>
      fixture.events.map((event) => JSON.stringify(event)),
    );
    assert.ok(lines.length > 0);
    const jsonlPath = join(tempDir, 'events.jsonl');
    writeFileSync(jsonlPath, lines.join('\n') + '\n', 'utf8');
    const text = readFileSync(jsonlPath, 'utf8');
    for (const field of FORBIDDEN_PERSISTED_FIELDS) {
      assert.ok(
        !new RegExp(`"${field}"\\s*:`).test(text),
        `persisted JSONL contains forbidden field ${field}`,
      );
    }
    // Every line round-trips as a runscope.event/v1 record.
    for (const line of text.trim().split('\n')) {
      const record = JSON.parse(line) as { schema?: unknown };
      assert.equal(record.schema, EVENT_SCHEMA);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
````
--- END FILE: tests/integration/trace-suite.test.ts ---

### 19. `tests/oracle/oracle.test.ts`

- SHA-256：`e52dc77e380bce0cd86421fcaf2262b41ca2a8636e7107522533b99f37488e5b`
- 字节：5171

--- START FILE: tests/oracle/oracle.test.ts (SHA-256: e52dc77e380bce0cd86421fcaf2262b41ca2a8636e7107522533b99f37488e5b) ---
````typescript
/**
 * P035-T007 oracle tests.
 *
 * The oracle (`oracle.ts`) is the independent reference implementation:
 * it must agree with every fixture manifest on its own, before the
 * production analyzer is even consulted. This file also carries the
 * independence guard: the oracle source may import only the frozen
 * schema constants (`src/core/types.ts`) and Node built-ins — never the
 * production analyzer or any of its helpers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictOracle } from './oracle.ts';
import {
  loadTraces,
  normalizeFinding,
  sortFindings,
} from '../fixture-loader.ts';
import type { TraceFixture } from '../fixture-loader.ts';

/** Every import specifier found in the oracle source must be allowed. */
test('oracle independence guard: only types.ts + node built-ins may be imported', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, 'oracle.ts'), 'utf8');
  const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(
    (match) => match[1] ?? '',
  );
  assert.ok(
    specifiers.length > 0,
    'guard found no imports at all — the regex may be broken',
  );
  for (const specifier of specifiers) {
    const allowed =
      specifier === '../../src/core/types.ts' ||
      specifier.startsWith('node:');
    assert.ok(
      allowed,
      `oracle.ts imports forbidden module: ${specifier}`,
    );
  }
  // Belt and braces: the forbidden module names must not appear in any
  // import statement, even under a different relative spelling.
  const forbidden = [
    'analyzer',
    'transition',
    'path-normalize',
    'repo-root',
    'command-classifier',
    'store/',
  ];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('import ')) continue;
    for (const name of forbidden) {
      assert.ok(
        !trimmed.includes(name),
        `oracle.ts import line mentions forbidden module ${name}: ${trimmed}`,
      );
    }
  }
});

/** Compare one oracle prediction against one fixture manifest. */
function checkOracleAgainstFixture(fixture: TraceFixture): void {
  const result = predictOracle(fixture.events, {
    platform: fixture.platform,
    workspaceRoot: fixture.workspace_root,
  });
  assert.deepEqual(
    result.transitions,
    fixture.expected_transitions,
    `${fixture.trace_id}: oracle transitions differ from manifest`,
  );
  const actual = sortFindings(
    result.findings.map((finding) => normalizeFinding(finding)),
  );
  const expected = sortFindings(
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
  );
  assert.equal(
    actual.length,
    expected.length,
    `${fixture.trace_id}: oracle finding count ${actual.length} != expected ${expected.length} ` +
      `(actual ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`,
  );
  for (let i = 0; i < expected.length; i += 1) {
    const got = actual[i];
    const want = expected[i];
    assert.ok(got !== undefined && want !== undefined);
    assert.equal(got.rule_id, want.rule_id, `${fixture.trace_id}: rule_id`);
    assert.deepEqual(
      got.event_ids,
      want.event_ids,
      `${fixture.trace_id}: event_ids for ${want.rule_id}`,
    );
    for (const [key, value] of Object.entries(want.evidence)) {
      assert.deepEqual(
        got.evidence[key],
        value,
        `${fixture.trace_id}: evidence.${key} for ${want.rule_id}`,
      );
    }
  }
}

const traces = loadTraces();

test('oracle: 40 fixed fixtures load (20 abnormal + 20 normal)', () => {
  assert.equal(traces.length, 40);
  assert.equal(
    traces.filter((trace) => trace.kind === 'abnormal').length,
    20,
  );
  assert.equal(
    traces.filter((trace) => trace.kind === 'normal').length,
    20,
  );
  for (const trace of traces) {
    assert.equal(trace.synthetic, true, `${trace.trace_id}: synthetic`);
    assert.ok(trace.events.length >= 2, `${trace.trace_id}: events`);
  }
});

for (const fixture of traces) {
  test(`oracle matches manifest: ${fixture.trace_id} (${fixture.category})`, () => {
    checkOracleAgainstFixture(fixture);
  });
}

test('oracle: abnormal traces carry an expected signal (finding or transition fact)', () => {
  for (const fixture of traces.filter(
    (trace) => trace.kind === 'abnormal',
  )) {
    const hasFinding = fixture.expected_findings.length > 0;
    const hasSwitchOrReturn = fixture.expected_transitions.some(
      (transition) =>
        transition === 'REPO_SWITCH' || transition === 'ANCHOR_RETURN',
    );
    assert.ok(
      hasFinding || hasSwitchOrReturn,
      `${fixture.trace_id}: abnormal trace has neither a finding nor a switch/return transition`,
    );
  }
});

test('oracle: normal traces expect zero findings', () => {
  for (const fixture of traces.filter(
    (trace) => trace.kind === 'normal',
  )) {
    assert.deepEqual(
      fixture.expected_findings,
      [],
      `${fixture.trace_id}: normal trace must expect no findings`,
    );
  }
});
````
--- END FILE: tests/oracle/oracle.test.ts ---

### 20. `tests/oracle/oracle.ts`

- SHA-256：`0cbf704a0fcd8aa9227b50f9dc5db08fb81c32588eaf6b27a1429a88a53bb6cd`
- 字节：11818

--- START FILE: tests/oracle/oracle.ts (SHA-256: 0cbf704a0fcd8aa9227b50f9dc5db08fb81c32588eaf6b27a1429a88a53bb6cd) ---
````typescript
/**
 * P035 RunScope — independent oracle (T007).
 *
 * ORACLE INDEPENDENCE RULE (enforced by `oracle.test.ts`):
 * this file must NEVER import the production analyzer, the transition
 * classifier, the path normalizer, the repo-root resolver, the command
 * classifier, or any store module. The ONLY project import allowed is
 * the frozen schema constants in `src/core/types.ts` (rule thresholds,
 * session-quality helpers, evidence shapes). Everything else here is
 * re-derived from the product book (PROJECT_BOOK.md v1.0.0 §3.4–§3.5)
 * using only Node built-ins (`node:path`). If this file and the
 * production analyzer ever disagree, that is a real signal — do not
 * "fix" the oracle to match the analyzer; report it (see T007 receipt
 * / KNOWN_LIMITATIONS) and let the coordinator decide.
 *
 * What the oracle re-implements, independently and table-driven from
 * the frozen constants:
 * - sorting by (`timestamp`, `sequence`);
 * - grouping: reliable session (`exact` / `inferred` + non-empty id)
 *   -> session group; otherwise non-empty `workspace_id` -> workspace
 *   timeline group (transitions only, never findings); otherwise the
 *   event belongs to no timeline and is skipped;
 * - session anchor: explicit `workspaceRoot` when given, else the
 *   first resolved cwd of the group;
 * - transition priority: REPO_SWITCH > ANCHOR_RETURN > UNRESOLVED >
 *   SAME_DIR > DESCENDANT > ANCESTOR > SIBLING;
 * - CD_NOT_PERSISTED: a CD_INTENT event whose immediately-next event
 *   in the same reliable session starts from the same cwd_key;
 * - PATH_PROBE_LOOP: a run of consecutive PATH_PROBE events in one
 *   reliable session whose first satisfying window of
 *   `RULES.PATH_PROBE_LOOP.min_consecutive_probes` probes shares one
 *   cwd_key and spans at most `RULES.PATH_PROBE_LOOP.max_window_seconds`
 *   seconds; exactly one finding per run.
 *
 * The oracle is deliberately written in a different style from the
 * production code (small local helpers, no shared modules) so that a
 * shared bug cannot hide in a shared helper.
 */

import * as posixPath from 'node:path/posix';
import * as win32Path from 'node:path/win32';
import { RULES, isReliableSessionQuality } from '../../src/core/types.ts';
import type {
  CdNotPersistedEvidence,
  PathTransition,
  ProbeLoopEvidence,
  RunScopeEvent,
  RuleId,
} from '../../src/core/types.ts';

/** Platforms the oracle compares paths on. */
export type OraclePlatform = 'posix' | 'win32';

export interface OracleOptions {
  workspaceRoot?: string | null;
  platform?: OraclePlatform;
}

export interface OracleFinding {
  rule_id: RuleId;
  event_ids: string[];
  evidence: ProbeLoopEvidence | CdNotPersistedEvidence;
}

export interface OracleResult {
  transitions: PathTransition[];
  findings: OracleFinding[];
}

type PathModule = typeof posixPath | typeof win32Path;

function pathModule(platform: OraclePlatform): PathModule {
  return platform === 'win32' ? win32Path : posixPath;
}

/** Epoch ms for an ISO-8601 timestamp, or null when unparseable. */
function toMs(timestamp: string): number | null {
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Comparison key for one absolute path, re-derived from the spec
 * (§3.2): case-folded on Windows, case-sensitive on POSIX, trailing
 * separator dropped except on a root.
 */
export function oracleCwdKey(
  displayPath: string,
  platform: OraclePlatform,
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
  }
  const root = pm.parse(normalized).root;
  if (normalized.length > root.length && normalized.endsWith(pm.sep)) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/**
 * Relative path of `to` from `from`, or null when `to` is not inside
 * (or equal to) `from`. Containment is decided with `path.relative`,
 * never with a string prefix.
 */
function oracleRelativePath(
  from: string,
  to: string,
  platform: OraclePlatform,
): string | null {
  const pm = pathModule(platform);
  const rel = pm.relative(from, to);
  if (rel === '') return '';
  if (rel === '..' || rel.startsWith(`..${pm.sep}`)) return null;
  if (pm.isAbsolute(rel)) return null;
  return rel;
}

/** Grouping key for one event, or null when it belongs to no timeline. */
function oracleGroupKey(
  event: RunScopeEvent,
): { kind: 'session' | 'workspace'; key: string } | null {
  if (
    isReliableSessionQuality(event.session_quality) &&
    event.session_id !== null &&
    event.session_id !== ''
  ) {
    return { kind: 'session', key: event.session_id };
  }
  if (event.workspace_id !== null && event.workspace_id !== '') {
    return { kind: 'workspace', key: event.workspace_id };
  }
  return null;
}

/** Transition for one adjacent pair, priority per the product book. */
function oracleTransition(
  prev: RunScopeEvent,
  next: RunScopeEvent,
  anchorKey: string | null,
  platform: OraclePlatform,
): PathTransition {
  // 1. Both repo roots known and different.
  if (
    prev.repo_root !== null &&
    next.repo_root !== null &&
    oracleCwdKey(prev.repo_root, platform) !==
      oracleCwdKey(next.repo_root, platform)
  ) {
    return 'REPO_SWITCH';
  }
  // 2. Next lands on the anchor while previous was elsewhere.
  if (
    anchorKey !== null &&
    next.cwd_key !== null &&
    next.cwd_key === anchorKey &&
    prev.cwd_key !== anchorKey
  ) {
    return 'ANCHOR_RETURN';
  }
  // 3. Either cwd unresolvable.
  if (prev.cwd === null || next.cwd === null) {
    return 'UNRESOLVED';
  }
  // 4. Same directory.
  if (
    prev.cwd_key !== null &&
    next.cwd_key !== null &&
    prev.cwd_key === next.cwd_key
  ) {
    return 'SAME_DIR';
  }
  // 5./6. Containment.
  if (oracleRelativePath(prev.cwd, next.cwd, platform) !== null) {
    return 'DESCENDANT';
  }
  if (oracleRelativePath(next.cwd, prev.cwd, platform) !== null) {
    return 'ANCESTOR';
  }
  // 7. Anything else resolved and distinct.
  return 'SIBLING';
}

interface OracleGroup {
  sessionId: string | null;
  workspaceId: string | null;
  reliable: boolean;
  events: RunScopeEvent[];
}

/**
 * Independent prediction for one batch of events. Pure function: no
 * I/O, no production imports, no retained state.
 */
export function predictOracle(
  events: readonly RunScopeEvent[],
  options: OracleOptions = {},
): OracleResult {
  const platform: OraclePlatform =
    options.platform ?? (process.platform === 'win32' ? 'win32' : 'posix');

  const sorted = [...events].sort((a, b) => {
    const aMs = toMs(a.timestamp) ?? 0;
    const bMs = toMs(b.timestamp) ?? 0;
    if (aMs !== bMs) return aMs - bMs;
    return a.sequence - b.sequence;
  });

  const groups: OracleGroup[] = [];
  const byKey = new Map<string, OracleGroup>();
  for (const event of sorted) {
    const key = oracleGroupKey(event);
    if (key === null) continue;
    const mapKey = `${key.kind}:${key.key}`;
    let group = byKey.get(mapKey);
    if (group === undefined) {
      group = {
        sessionId: key.kind === 'session' ? key.key : null,
        workspaceId:
          key.kind === 'workspace' ? key.key : event.workspace_id,
        reliable: key.kind === 'session',
        events: [],
      };
      byKey.set(mapKey, group);
      groups.push(group);
    }
    group.events.push(event);
  }

  const transitions: PathTransition[] = [];
  const findings: OracleFinding[] = [];

  for (const group of groups) {
    // Anchor: explicit workspace root, else first resolved cwd.
    let anchorKey: string | null = null;
    if (options.workspaceRoot !== null && options.workspaceRoot !== undefined) {
      anchorKey = oracleCwdKey(options.workspaceRoot, platform);
    } else {
      for (const event of group.events) {
        if (event.cwd !== null && event.cwd !== '') {
          anchorKey =
            event.cwd_key ?? oracleCwdKey(event.cwd, platform);
          break;
        }
      }
    }

    for (let i = 1; i < group.events.length; i += 1) {
      const prev = group.events[i - 1];
      const next = group.events[i];
      if (prev === undefined || next === undefined) continue;
      transitions.push(oracleTransition(prev, next, anchorKey, platform));
    }

    if (!group.reliable) continue;

    // CD_NOT_PERSISTED: each CD_INTENT vs its immediate successor.
    for (let i = 0; i < group.events.length; i += 1) {
      const cdEvent = group.events[i];
      if (cdEvent === undefined || cdEvent.command_kind !== 'CD_INTENT') {
        continue;
      }
      const nextEvent = group.events[i + 1];
      if (nextEvent === undefined) continue;
      if (
        cdEvent.cwd === null ||
        nextEvent.cwd === null ||
        cdEvent.cwd_key === null ||
        nextEvent.cwd_key === null ||
        cdEvent.cwd_key !== nextEvent.cwd_key
      ) {
        continue;
      }
      const evidence: CdNotPersistedEvidence = {
        base_cwd: cdEvent.cwd,
        next_cwd: nextEvent.cwd,
        recognized_syntax: true,
      };
      findings.push({
        rule_id: 'CD_NOT_PERSISTED',
        event_ids: [cdEvent.event_id, nextEvent.event_id],
        evidence,
      });
    }

    // PATH_PROBE_LOOP: maximal consecutive-probe runs, first window.
    const minProbes = RULES.PATH_PROBE_LOOP.min_consecutive_probes;
    const maxWindow = RULES.PATH_PROBE_LOOP.max_window_seconds;
    let runStart = -1;
    const flushRun = (runEndExclusive: number): void => {
      if (runStart === -1) return;
      const run = group.events.slice(runStart, runEndExclusive);
      runStart = -1;
      for (let w = 0; w + minProbes <= run.length; w += 1) {
        const window = run.slice(w, w + minProbes);
        const first = window[0];
        const last = window[window.length - 1];
        if (first === undefined || last === undefined) continue;
        const firstKey = first.cwd_key;
        if (firstKey === null) continue;
        let sameCwd = true;
        for (const probe of window) {
          if (probe.cwd_key === null || probe.cwd_key !== firstKey) {
            sameCwd = false;
            break;
          }
        }
        if (!sameCwd) continue;
        const firstMs = toMs(first.timestamp);
        const lastMs = toMs(last.timestamp);
        if (firstMs === null || lastMs === null) continue;
        const windowSeconds = (lastMs - firstMs) / 1000;
        if (windowSeconds < 0 || windowSeconds > maxWindow) continue;
        const evidence: ProbeLoopEvidence = {
          probe_count: window.length,
          window_seconds: windowSeconds,
          same_cwd: true,
        };
        findings.push({
          rule_id: 'PATH_PROBE_LOOP',
          event_ids: window.map((probe) => probe.event_id),
          evidence,
        });
        return;
      }
    };
    for (let i = 0; i < group.events.length; i += 1) {
      const event = group.events[i];
      if (event !== undefined && event.command_kind === 'PATH_PROBE') {
        if (runStart === -1) runStart = i;
      } else {
        flushRun(i);
      }
    }
    flushRun(group.events.length);
  }

  // Deterministic order: findings follow first-witness order.
  const indexOf = new Map<string, number>();
  for (const group of groups) {
    group.events.forEach((event, i) => {
      if (!indexOf.has(event.event_id)) indexOf.set(event.event_id, i);
    });
  }
  findings.sort((a, b) => {
    const aFirst = a.event_ids[0] ?? '';
    const bFirst = b.event_ids[0] ?? '';
    return (indexOf.get(aFirst) ?? 0) - (indexOf.get(bFirst) ?? 0);
  });

  return { transitions, findings };
}
````
--- END FILE: tests/oracle/oracle.ts ---

### 21. `tests/unit/analyzer.test.ts`

- SHA-256：`2f682a402dc0f4993de0569db8509abb8785821711b5a1cf7c9369af5fecc115`
- 字节：25480

--- START FILE: tests/unit/analyzer.test.ts (SHA-256: 2f682a402dc0f4993de0569db8509abb8785821711b5a1cf7c9369af5fecc115) ---
````typescript
/**
 * P035-T006 analyzer unit tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero
 * deps). Run with `npm test` — Node 24 type-strips this .ts file
 * directly. All events are synthesized inline (no `fixtures/` —
 * fixtures belong to T007); only the fields the analyzer reads are
 * varied. Thresholds (3 probes / 90 seconds) are asserted through
 * behaviour, never restated as literals in the analyzer; the tests
 * below use the frozen `RULES` values as the boundary inputs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_SCHEMA, RULES } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { analyzeEvents, groupKeyForEvent } from '../../src/core/analyzer.ts';

const BASE_MS = Date.UTC(2026, 10, 29, 10, 0, 0);

/** ISO timestamp `seconds` after the base time. */
function at(seconds: number): string {
  return new Date(BASE_MS + seconds * 1000).toISOString();
}

let seq = 0;

/**
 * Minimal event. Defaults: reliable session `session_1`, workspace
 * `workspace_01`, cwd `/work/monorepo` (repo root itself), kind
 * `OTHER`. Every test overrides what it needs.
 */
function ev(
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  seq += 1;
  return {
    schema: EVENT_SCHEMA,
    event_id: `evt_${String(seq).padStart(3, '0')}`,
    timestamp: at(seq),
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_1',
    session_quality: 'exact',
    tool_call_id: null,
    execution_id: `exec_${seq}`,
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: 0,
    duration_ms: 1,
    sequence: seq,
    ...overrides,
  };
}

/** A PATH_PROBE event at `cwd`, `seconds` after base. */
function probe(
  seconds: number,
  cwd = '/work/monorepo',
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  return ev({
    timestamp: at(seconds),
    cwd,
    cwd_key: cwd,
    command_kind: 'PATH_PROBE',
    command_family: 'pwd',
    ...overrides,
  });
}

/** A CD_INTENT event at `cwd`, `seconds` after base. */
function cdIntent(
  seconds: number,
  cwd = '/work/monorepo',
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  return ev({
    timestamp: at(seconds),
    cwd,
    cwd_key: cwd,
    command_kind: 'CD_INTENT',
    command_family: 'cd',
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

test('groupKeyForEvent: reliable session wins over workspace', () => {
  assert.deepEqual(groupKeyForEvent(ev()), {
    kind: 'session',
    key: 'session_1',
  });
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'inferred' })),
    { kind: 'session', key: 'session_1' },
  );
});

test('groupKeyForEvent: workspace/unknown fall back to workspace, then null', () => {
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'workspace', session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'unknown', session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  // Reliable quality but no session id: workspace fallback, not session.
  assert.deepEqual(
    groupKeyForEvent(ev({ session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  assert.equal(
    groupKeyForEvent(
      ev({ session_id: null, session_quality: 'unknown', workspace_id: null }),
    ),
    null,
  );
  assert.equal(
    groupKeyForEvent(ev({ session_id: '', workspace_id: '' })),
    null,
  );
});

test('empty input: no transitions, no findings', () => {
  assert.deepEqual(analyzeEvents([]), { transitions: [], findings: [] });
});

test('single event: no transition (no previous event), no finding', () => {
  const result = analyzeEvents([ev()]);
  assert.deepEqual(result.transitions, []);
  assert.deepEqual(result.findings, []);
});

test('events with neither reliable session nor workspace are excluded entirely', () => {
  const orphan = ev({
    session_id: null,
    session_quality: 'unknown',
    workspace_id: null,
  });
  const result = analyzeEvents([orphan, ev(), ev()]);
  // The orphan appears in NO transition record and NO finding; its
  // transition state is UNRESOLVED by definition (see analyzer docs).
  assert.equal(result.transitions.length, 1);
  assert.ok(
    result.transitions.every(
      (t) =>
        t.from_event_id !== orphan.event_id &&
        t.to_event_id !== orphan.event_id,
    ),
  );
  assert.deepEqual(result.findings, []);
});

// ---------------------------------------------------------------------------
// Ordering
// ---------------------------------------------------------------------------

test('out-of-order input is sorted by timestamp then sequence (input not mutated)', () => {
  const first = ev({ timestamp: at(0), cwd: '/work/monorepo' });
  const second = ev({
    timestamp: at(10),
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const third = ev({ timestamp: at(20), cwd: '/work/monorepo' });
  const input = [third, first, second];
  const snapshot = [...input];
  const result = analyzeEvents(input);
  assert.deepEqual(input, snapshot, 'input array must not be reordered');
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['DESCENDANT', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(
    result.transitions.map((t) => t.from_event_id),
    [first.event_id, second.event_id],
  );
});

test('equal timestamps fall back to sequence order', () => {
  const a = ev({ timestamp: at(5), sequence: 2 });
  const b = ev({
    timestamp: at(5),
    sequence: 1,
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const result = analyzeEvents([a, b]);
  assert.equal(result.transitions.length, 1);
  // Lower sequence first: b (web) then a (root) => ANCESTOR.
  assert.equal(result.transitions[0]?.transition, 'ANCESTOR');
});

test('frozen input is analyzed without mutation', () => {
  const events = Object.freeze([
    Object.freeze(ev()),
    Object.freeze(ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' })),
  ]);
  const result = analyzeEvents(events);
  assert.equal(result.transitions[0]?.transition, 'DESCENDANT');
});

// ---------------------------------------------------------------------------
// Anchor and the seven transitions, end to end
// ---------------------------------------------------------------------------

test('anchor: first resolved cwd is the anchor; returning to it is ANCHOR_RETURN', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(20), cwd: '/work/monorepo' }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['DESCENDANT', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

test('anchor: a leading unresolved cwd does not become the anchor', () => {
  const events = [
    ev({ timestamp: at(0), cwd: null, cwd_key: null, cwd_status: 'missing' }),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({
      timestamp: at(20),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(30), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }),
  ];
  const result = analyzeEvents(events);
  // Anchor is /work/monorepo/apps/web (first resolved cwd). Per the
  // T006 card's literal priority, ANCHOR_RETURN is checked BEFORE the
  // null-cwd check: the first event's cwd is unknown (null != anchor)
  // and the second event lands on the anchor, so the pair is an
  // ANCHOR_RETURN, not UNRESOLVED. The rest are SAME_DIR.
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['ANCHOR_RETURN', 'SAME_DIR', 'SAME_DIR'],
  );
});

test('explicit workspaceRoot overrides the per-session anchor', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/elsewhere', cwd_key: '/work/elsewhere' }),
    ev({ timestamp: at(10), cwd: '/work/root', cwd_key: '/work/root' }),
  ];
  const result = analyzeEvents(events, { workspaceRoot: '/work/root' });
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['ANCHOR_RETURN'],
  );
  // Without the option the same pair is just a sibling move.
  const plain = analyzeEvents(events);
  assert.deepEqual(
    plain.transitions.map((t) => t.transition),
    ['SIBLING'],
  );
});

test('all seven transitions in one reliable session trace', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }), // anchor, repo R1
    ev({ timestamp: at(10), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }), // DESCENDANT
    ev({ timestamp: at(20), cwd: '/work/monorepo' }), // ANCHOR_RETURN
    ev({ timestamp: at(30), cwd: '/work/monorepo' }), // SAME_DIR
    ev({ timestamp: at(40), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }), // REPO_SWITCH
    ev({ timestamp: at(50), cwd: '/work/repo-b/pkg', cwd_key: '/work/repo-b/pkg', repo_root: '/work/repo-b' }), // DESCENDANT
    ev({ timestamp: at(60), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }), // ANCESTOR
    ev({ timestamp: at(70), cwd: '/work/repo-c', cwd_key: '/work/repo-c', repo_root: null, repo_root_status: 'not_git' }), // SIBLING (repo unknown)
    ev({ timestamp: at(80), cwd: null, cwd_key: null, cwd_status: 'missing', repo_root: null, repo_root_status: 'unavailable' }), // UNRESOLVED
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    [
      'DESCENDANT',
      'ANCHOR_RETURN',
      'SAME_DIR',
      'REPO_SWITCH',
      'DESCENDANT',
      'ANCESTOR',
      'SIBLING',
      'UNRESOLVED',
    ],
  );
  // Directory changes alone never produce findings.
  assert.deepEqual(result.findings, []);
});

test('cwd empty: UNRESOLVED transition, no finding from the gap alone', () => {
  const events = [
    ev({ timestamp: at(0) }),
    ev({ timestamp: at(10), cwd: null, cwd_key: null, cwd_status: 'denied' }),
    ev({ timestamp: at(20) }),
  ];
  const result = analyzeEvents(events);
  // First pair: previous cwd known, next null -> UNRESOLVED. Second
  // pair: previous cwd unknown, next lands on the anchor -> per the
  // card's literal priority (anchor check before null check) this is
  // an ANCHOR_RETURN, not UNRESOLVED.
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['UNRESOLVED', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

// ---------------------------------------------------------------------------
// CD_NOT_PERSISTED
// ---------------------------------------------------------------------------

test('CD_NOT_PERSISTED: cd followed by a call from the same base cwd triggers', () => {
  const cd = cdIntent(0);
  const next = ev({ timestamp: at(10) }); // still /work/monorepo
  const result = analyzeEvents([cd, next]);
  assert.equal(result.findings.length, 1);
  const finding = result.findings[0];
  assert.equal(finding?.rule_id, 'CD_NOT_PERSISTED');
  assert.equal(finding?.severity, 'warning');
  assert.equal(finding?.session_id, 'session_1');
  assert.deepEqual(finding?.event_ids, [cd.event_id, next.event_id]);
  assert.equal(finding?.cwd, '/work/monorepo');
  assert.deepEqual(finding?.evidence, {
    base_cwd: '/work/monorepo',
    next_cwd: '/work/monorepo',
    recognized_syntax: true,
  });
  assert.equal(finding?.confidence, 'deterministic_rule');
});

test('CD_NOT_PERSISTED: next call really went to the new directory — no finding', () => {
  const cd = cdIntent(0);
  const next = ev({
    timestamp: at(10),
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const result = analyzeEvents([cd, next]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: cd as the last event has no next call — no finding', () => {
  const result = analyzeEvents([ev({ timestamp: at(0) }), cdIntent(10)]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: next cwd unresolved — no finding (fail closed)', () => {
  const cd = cdIntent(0);
  const next = ev({
    timestamp: at(10),
    cwd: null,
    cwd_key: null,
    cwd_status: 'missing',
  });
  const result = analyzeEvents([cd, next]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: only the immediately next event counts', () => {
  // cd, then a call that DID move (no finding for the cd), then a
  // call back at the base cwd (not adjacent to the cd — no finding).
  const events = [
    cdIntent(0),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(20) }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: two separate cd events can each trigger', () => {
  const cd1 = cdIntent(0);
  const after1 = ev({ timestamp: at(10) });
  const cd2 = cdIntent(20);
  const after2 = ev({ timestamp: at(30) });
  const result = analyzeEvents([cd1, after1, cd2, after2]);
  assert.equal(result.findings.length, 2);
  assert.ok(
    result.findings.every((f) => f.rule_id === 'CD_NOT_PERSISTED'),
  );
  assert.deepEqual(
    result.findings.map((f) => f.event_ids),
    [
      [cd1.event_id, after1.event_id],
      [cd2.event_id, after2.event_id],
    ],
  );
});

// ---------------------------------------------------------------------------
// PATH_PROBE_LOOP
// ---------------------------------------------------------------------------

test('PATH_PROBE_LOOP: 2 consecutive probes do not trigger', () => {
  const result = analyzeEvents([probe(0), probe(5)]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: 3 consecutive probes in the same cwd trigger', () => {
  const p1 = probe(0);
  const p2 = probe(5);
  const p3 = probe(9);
  const result = analyzeEvents([p1, p2, p3]);
  assert.equal(result.findings.length, 1);
  const finding = result.findings[0];
  assert.equal(finding?.rule_id, 'PATH_PROBE_LOOP');
  assert.equal(finding?.severity, 'warning');
  assert.equal(finding?.session_id, 'session_1');
  // Minimal witness set: only the three probes.
  assert.deepEqual(finding?.event_ids, [p1.event_id, p2.event_id, p3.event_id]);
  assert.equal(finding?.cwd, '/work/monorepo');
  assert.deepEqual(finding?.evidence, {
    probe_count: RULES.PATH_PROBE_LOOP.min_consecutive_probes,
    window_seconds: 9,
    same_cwd: true,
  });
});

test('PATH_PROBE_LOOP: exactly at the 90s window boundary triggers', () => {
  const result = analyzeEvents([
    probe(0),
    probe(45),
    probe(RULES.PATH_PROBE_LOOP.max_window_seconds),
  ]);
  assert.equal(result.findings.length, 1);
  const evidence = result.findings[0]?.evidence;
  assert.equal(
    (evidence as { window_seconds: number }).window_seconds,
    RULES.PATH_PROBE_LOOP.max_window_seconds,
  );
});

test('PATH_PROBE_LOOP: span over the 90s window does not trigger', () => {
  const result = analyzeEvents([probe(0), probe(50), probe(100)]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: 5 consecutive probes produce exactly ONE finding (first window)', () => {
  const probes = [probe(0), probe(2), probe(4), probe(6), probe(8)];
  const result = analyzeEvents(probes);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    probes[0]?.event_id,
    probes[1]?.event_id,
    probes[2]?.event_id,
  ]);
  assert.equal(
    (result.findings[0]?.evidence as { probe_count: number }).probe_count,
    3,
  );
});

test('PATH_PROBE_LOOP: cwd change inside the run — first satisfying window wins', () => {
  // Probes 1-2 at /work/monorepo, probes 3-5 at /work/other: the
  // first window (A,A,B) fails same-cwd, the second (B,B,B) triggers.
  const p1 = probe(0, '/work/monorepo');
  const p2 = probe(2, '/work/monorepo');
  const p3 = probe(4, '/work/other');
  const p4 = probe(6, '/work/other');
  const p5 = probe(8, '/work/other');
  const result = analyzeEvents([p1, p2, p3, p4, p5]);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    p3.event_id,
    p4.event_id,
    p5.event_id,
  ]);
  assert.equal(result.findings[0]?.cwd, '/work/other');
});

test('PATH_PROBE_LOOP: probes split across two cwds with no 3-in-a-row — no finding', () => {
  const result = analyzeEvents([
    probe(0, '/work/monorepo'),
    probe(2, '/work/monorepo'),
    probe(4, '/work/other'),
    probe(6, '/work/other'),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: a non-probe event in the middle breaks the run', () => {
  const result = analyzeEvents([
    probe(0),
    probe(2),
    ev({ timestamp: at(4) }), // OTHER breaks consecutiveness
    probe(6),
    probe(8),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: two separate runs of 3 produce two findings', () => {
  const run1 = [probe(0), probe(2), probe(4)];
  const middle = ev({ timestamp: at(6) });
  const run2 = [probe(10), probe(12), probe(14)];
  const result = analyzeEvents([...run1, middle, ...run2]);
  assert.equal(result.findings.length, 2);
  assert.deepEqual(
    result.findings.map((f) => f.event_ids),
    [
      run1.map((p) => p.event_id),
      run2.map((p) => p.event_id),
    ],
  );
});

test('PATH_PROBE_LOOP: a probe with unresolved cwd cannot join a window', () => {
  const result = analyzeEvents([
    probe(0),
    probe(2, '/work/monorepo', { cwd: null, cwd_key: null, cwd_status: 'missing' }),
    probe(4),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: surrounding non-probe events are not in event_ids', () => {
  const before = ev({ timestamp: at(0) });
  const p1 = probe(10);
  const p2 = probe(12);
  const p3 = probe(14);
  const after = ev({ timestamp: at(20) });
  const result = analyzeEvents([before, p1, p2, p3, after]);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    p1.event_id,
    p2.event_id,
    p3.event_id,
  ]);
});

// ---------------------------------------------------------------------------
// Session reliability / suppression
// ---------------------------------------------------------------------------

test('suppression: workspace/unknown events NEVER produce session-level findings', () => {
  // Three probes in one workspace, no reliable session — even though
  // the count, cwd and window would satisfy the rule.
  const wsEvents = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_id: null,
    session_quality: 'workspace' as const,
  }));
  const result = analyzeEvents(wsEvents);
  assert.deepEqual(result.findings, []);
  // The workspace timeline itself is still recorded.
  assert.equal(result.transitions.length, 2);
  assert.ok(result.transitions.every((t) => t.transition === 'SAME_DIR'));

  const unknownEvents = [probe(10), probe(12), probe(14)].map((e) => ({
    ...e,
    session_id: null,
    session_quality: 'unknown' as const,
  }));
  assert.deepEqual(analyzeEvents(unknownEvents).findings, []);
});

test('suppression: CD_NOT_PERSISTED never fires for workspace-quality events', () => {
  const cd = { ...cdIntent(0), session_id: null, session_quality: 'workspace' as const };
  const next = { ...ev({ timestamp: at(10) }), session_id: null, session_quality: 'workspace' as const };
  assert.deepEqual(analyzeEvents([cd, next]).findings, []);
});

test('inferred session quality IS reliable: probe loop triggers', () => {
  const events = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_quality: 'inferred' as const,
  }));
  const result = analyzeEvents(events);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
});

test('findings are scoped per session: a loop in one session does not leak to another', () => {
  const s1 = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_id: 'session_1',
  }));
  const s2 = [probe(1), probe(3)].map((e) => ({
    ...e,
    session_id: 'session_2',
    cwd: '/work/other',
    cwd_key: '/work/other',
    repo_root: '/work/other',
  }));
  const result = analyzeEvents([...s1, ...s2]);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.session_id, 'session_1');
  assert.deepEqual(result.findings[0]?.event_ids, s1.map((p) => p.event_id));
  // Transitions stay inside each session: 2 (s1) + 1 (s2).
  assert.equal(result.transitions.length, 3);
});

test('REPO_SWITCH / ANCHOR_RETURN are transition-only: they never become findings', () => {
  // e1 root (repo R1) -> e2 repo-b (REPO_SWITCH) -> e3 web (repo R1
  // again, so REPO_SWITCH) -> e4 root (ANCHOR_RETURN, same repo).
  // Note the e2->e3 pair is a switch, not a return: leaving repo-b
  // for the monorepo changes repo_root, and REPO_SWITCH outranks
  // ANCHOR_RETURN.
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }),
    ev({ timestamp: at(10), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }),
    ev({ timestamp: at(20), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }),
    ev({ timestamp: at(30), cwd: '/work/monorepo' }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['REPO_SWITCH', 'REPO_SWITCH', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

test('workspace timeline: transitions are computed but no findings, even with cd + probes', () => {
  const cd = {
    ...cdIntent(0),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p1 = {
    ...probe(10),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p2 = {
    ...probe(12),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p3 = {
    ...probe(14),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const result = analyzeEvents([cd, p1, p2, p3]);
  assert.deepEqual(result.findings, []);
  assert.equal(result.transitions.length, 3);
});

// ---------------------------------------------------------------------------
// T013-FIX-01 (F-08): config `analysis.*` thresholds wired into the
// analyzer via AnalyzerOptions. Defaults stay the frozen RULES values.
// ---------------------------------------------------------------------------

test('F-08: probeLoopMinCount override lowers the probe-loop threshold', () => {
  const events = [probe(0), probe(5)];
  // Two probes: below the frozen default of 3, so no finding by default.
  assert.equal(analyzeEvents(events).findings.length, 0);
  // With the config threshold tightened to 2, the same two probes fire.
  const overridden = analyzeEvents(events, { probeLoopMinCount: 2 });
  assert.equal(overridden.findings.length, 1);
  assert.equal(overridden.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
  assert.equal((overridden.findings[0]?.evidence as { probe_count: number }).probe_count, 2);
});

test('F-08: probeLoopMaxGapSeconds override narrows / widens the window', () => {
  const events = [probe(0), probe(30), probe(60)];
  // 60 s span: inside the frozen default window (90 s).
  assert.equal(analyzeEvents(events).findings.length, 1);
  // Narrowed to 30 s: the same three probes no longer fit one window.
  assert.equal(analyzeEvents(events, { probeLoopMaxGapSeconds: 30 }).findings.length, 0);
  // A 100 s span is outside the default window but inside a 120 s one.
  const wide = [probe(0), probe(50), probe(100)];
  assert.equal(analyzeEvents(wide).findings.length, 0);
  assert.equal(analyzeEvents(wide, { probeLoopMaxGapSeconds: 120 }).findings.length, 1);
});

test('F-08: probeLoopConsecutiveOnly=false counts probes across other calls', () => {
  const events = [
    probe(0),
    probe(5),
    ev({ timestamp: at(10), command_kind: 'OTHER', command_family: 'other' }),
    probe(15),
  ];
  // Default: the OTHER call breaks the run, so no loop.
  assert.equal(analyzeEvents(events).findings.length, 0);
  // Non-consecutive counting: the three probes form one loop.
  const relaxed = analyzeEvents(events, { probeLoopConsecutiveOnly: false });
  assert.equal(relaxed.findings.length, 1);
  assert.equal(relaxed.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
  assert.deepEqual(
    relaxed.findings[0]?.event_ids,
    [events[0]?.event_id, events[1]?.event_id, events[3]?.event_id],
  );
});

test('F-08: invalid threshold overrides fall back to the frozen RULES (fail-closed)', () => {
  const two = [probe(0), probe(5)];
  // minCount below the isValidConfig floor (2) must not loosen the rule.
  assert.equal(analyzeEvents(two, { probeLoopMinCount: 1 }).findings.length, 0);
  const three = [probe(0), probe(30), probe(60)];
  // A non-positive window must not disable the rule.
  assert.equal(analyzeEvents(three, { probeLoopMaxGapSeconds: 0 }).findings.length, 1);
});
````
--- END FILE: tests/unit/analyzer.test.ts ---

### 22. `tests/unit/codex-adapter.test.ts`

- SHA-256：`cb64bccae4e5d550f92fac83757f94cff68b04f3b76cef92ed4fe5551fda9eb2`
- 字节：27596

--- START FILE: tests/unit/codex-adapter.test.ts (SHA-256: cb64bccae4e5d550f92fac83757f94cff68b04f3b76cef92ed4fe5551fda9eb2) ---
````typescript
/**
 * P035-T008 Codex adapter tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run with `node --test tests/unit/codex-adapter.test.ts` or via
 * `npm test` (whole suite).
 *
 * Coverage contract (task card P035-T008, as corrected by P035-T008-FIX):
 * - ONE-CALL-ONE-EVENT: a `PreToolUse` hook payload produces one
 *   `runscope.event/v1` with session_id, session_quality,
 *   tool_call_id, cwd, cwd_key, repo_root; a `PostToolUse` payload
 *   creates NO event (it is parsed, then ignored as a no-op — the
 *   append-only store offers no update-by-`tool_call_id` to merge
 *   exit_code/duration_ms onto the Pre event). A Post arriving with
 *   no corresponding Pre likewise creates nothing. The deleted
 *   `CodexCallTracker` (in-process pairing) is gone: hook calls run
 *   as separate processes and could never share it, and pairing two
 *   events per call was the defect.
 * - End-to-end invariant (real adapter + real store + frozen
 *   analyzer): 1x `cd` (Pre+Post) + 1x `pwd` (Pre+Post, cd
 *   persisted) -> 0 findings; 2x `pwd` (Pre+Post each) -> 0
 *   findings; 3x `pwd` (Pre+Post each) -> exactly 1
 *   `PATH_PROBE_LOOP` with a 3-event witness. One documented
 *   all-base variant: `cd` + `pwd` both starting at base yields
 *   exactly 1 `CD_NOT_PERSISTED` — the frozen analyzer's intended
 *   true positive (fixture ab-01), not a duplication artifact; the
 *   fix removes the second (Pre-vs-own-Post) finding, not the
 *   detection itself.
 * - Command text goes to `classifyCommand` only and never appears
 *   in the event (privacy invariant, asserted with the frozen
 *   `FORBIDDEN_PERSISTED_FIELDS` list).
 * - `tool_use_id` missing -> `tool_call_id: null`, but
 *   `session_quality` stays `'exact'`: the session id is
 *   adapter-supplied, so only the tool-call link is lost
 *   (P035-T013-FIX-05 / F-09 — the old `'inferred'` downgrade
 *   contradicted the `types.ts` definition of `inferred`).
 * - Hooks are read-only: the adapter never mutates its input object
 *   (deep-frozen input), never returns a deny/rewrite, and the
 *   executable entrypoint exits 0 with empty stdout.
 * - Non-shell tools / unknown hook events / malformed stdin are
 *   `ignored`, never fatal.
 * - Snapshot fallback: workspace-level events with `session_id:
 *   null`, `session_quality: 'workspace'`, `tool_call_id: null`,
 *   `command_kind: 'UNKNOWN'`; nothing about a session is faked.
 *
 * All commands, cwds and session ids in this file are synthetic.
 * No live Codex call is made here (live check is recorded in
 * `evidence/adapters/codex-live-check.md`: 0 hook events observed
 * on this VM — the adapter is tested against the documented wire
 * format, as in the T001 spike).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  codexHookStdinToEvent,
  codexHookToEvent,
  collectWorkspaceSnapshot,
  extractCodexExitCode,
  listWorkspaceDirectories,
  runCodexHookMain,
} from '../../src/adapters/codex.ts';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import { JsonlStore } from '../../src/store/jsonl.ts';

const REPO_ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const ADAPTER_PATH = join(REPO_ROOT, 'src', 'adapters', 'codex.ts');
const FIXED_NOW = new Date('2026-11-30T01:50:00.000Z');

/** A temp dir that looks like a git worktree root (`.git/HEAD`). */
function makeGitDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'p035-t008-git-'));
  mkdirSync(join(dir, '.git'));
  writeFileSync(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main\n', 'utf8');
  mkdirSync(join(dir, 'sub'));
  return dir;
}

function prePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hook_event_name: 'PreToolUse',
    session_id: 'thr_synth_t008_001',
    tool_use_id: 'call_synth_t008_001',
    tool_name: 'Bash',
    cwd: '/tmp/p035-t008-synth',
    tool_input: { command: 'pwd' },
    ...overrides,
  };
}

function postPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hook_event_name: 'PostToolUse',
    session_id: 'thr_synth_t008_001',
    tool_use_id: 'call_synth_t008_001',
    tool_name: 'Bash',
    cwd: '/tmp/p035-t008-synth',
    tool_input: { command: 'pwd' },
    tool_response: { output: 'synthetic output, never persisted' },
    exit_code: 0,
    ...overrides,
  };
}

function deepFreeze(value: unknown): unknown {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

/** The exact frozen event key set (PROJECT_BOOK §7.1) — no more, no less. */
const EVENT_KEYS = [
  'schema',
  'event_id',
  'timestamp',
  'adapter',
  'workspace_id',
  'session_id',
  'session_quality',
  'tool_call_id',
  'execution_id',
  'os_pid',
  'cwd',
  'cwd_key',
  'cwd_status',
  'repo_root',
  'repo_root_status',
  'command_kind',
  'command_family',
  'exit_code',
  'duration_ms',
  'sequence',
].sort();

test('PreToolUse Bash pwd -> exact-session event, cwd + repo root resolved', () => {
  const gitDir = makeGitDir();
  try {
    const result = codexHookToEvent(prePayload({ cwd: gitDir }), {
      now: () => FIXED_NOW,
    });
    assert.equal(result.kind, 'event');
    if (result.kind !== 'event') return;
    const e = result.event;
    assert.equal(e.schema, 'runscope.event/v1');
    assert.equal(e.adapter, 'codex');
    assert.equal(e.session_id, 'thr_synth_t008_001');
    assert.equal(e.session_quality, 'exact');
    assert.equal(e.tool_call_id, 'call_synth_t008_001');
    assert.equal(e.cwd, gitDir);
    assert.equal(e.cwd_key, gitDir);
    assert.equal(e.cwd_status, 'resolved');
    assert.equal(e.repo_root, gitDir);
    assert.equal(e.repo_root_status, 'found');
    assert.equal(e.command_kind, 'PATH_PROBE');
    assert.equal(e.command_family, 'pwd');
    assert.equal(e.os_pid, null);
    assert.equal(e.exit_code, null);
    assert.equal(e.duration_ms, null);
    assert.equal(e.timestamp, '2026-11-30T01:50:00.000Z');
    assert.equal(e.sequence, 0);
    assert.notEqual(e.event_id, e.execution_id);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('PreToolUse in a subdir resolves repo root to the worktree root', () => {
  const gitDir = makeGitDir();
  try {
    const result = codexHookToEvent(prePayload({ cwd: join(gitDir, 'sub') }), {
      now: () => FIXED_NOW,
    });
    assert.equal(result.kind, 'event');
    if (result.kind !== 'event') return;
    assert.equal(result.event.cwd, join(gitDir, 'sub'));
    assert.equal(result.event.repo_root, gitDir);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('command classification comes from the classifier, never re-parsed here', () => {
  const cases: Array<[string, string, string]> = [
    ['ls', 'PATH_PROBE', 'ls'],
    ['cd sub', 'CD_INTENT', 'cd'],
    ['cd sub && pwd', 'UNKNOWN', 'cd'],
    ['git status', 'OTHER', 'other'],
    ['pwd -L', 'OTHER', 'pwd'],
  ];
  for (const [command, kind, family] of cases) {
    const result = codexHookToEvent(
      prePayload({ tool_input: { command } }),
      { now: () => FIXED_NOW },
    );
    assert.equal(result.kind, 'event', command);
    if (result.kind !== 'event') continue;
    assert.equal(result.event.command_kind, kind, command);
    assert.equal(result.event.command_family, family, command);
  }
});

test('PostToolUse creates NO event (one call, one event); exit_code is parsed, never persisted', () => {
  // Same tool_use_id as the Pre: a Post must not create a second event.
  const result = codexHookToEvent(postPayload({ exit_code: 3 }), {
    now: () => FIXED_NOW,
  });
  assert.equal(result.kind, 'ignored');
  if (result.kind !== 'ignored') return;
  assert.ok(
    result.reason.startsWith('PostToolUse does not create an event'),
    result.reason,
  );
  // The wire value is still parsed (helper stays testable for a future
  // store-update design) — it is just never turned into an event.
  assert.equal(extractCodexExitCode(postPayload({ exit_code: 3 })), 3);
  assert.equal(
    extractCodexExitCode(
      postPayload({ exit_code: undefined, tool_response: { exit_code: 7 } }),
    ),
    7,
  );
  // A Post with no corresponding Pre likewise creates nothing.
  const orphan = codexHookToEvent(
    postPayload({ tool_use_id: 'call_synth_t008_never_seen' }),
    { now: () => FIXED_NOW },
  );
  assert.equal(orphan.kind, 'ignored');
});

test('missing tool_use_id -> tool_call_id null, session_quality stays exact (F-09)', () => {
  const payload = prePayload();
  delete payload['tool_use_id'];
  const result = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(result.kind, 'event');
  if (result.kind !== 'event') return;
  assert.equal(result.event.tool_call_id, null);
  assert.equal(result.event.session_id, 'thr_synth_t008_001');
  // F-09: the session id is adapter-supplied, so its quality is
  // 'exact' even when the tool-call link is missing; only
  // tool_call_id degrades. 'inferred' is reserved for a session id
  // derived from a documented, deterministic link (types.ts).
  assert.equal(result.event.session_quality, 'exact');
});

test('missing session_id -> null session, workspace/unknown quality (never guessed)', () => {
  const payload = prePayload();
  delete payload['session_id'];
  const withWorkspace = codexHookToEvent(payload, {
    now: () => FIXED_NOW,
    workspaceId: 'ws_synth_001',
  });
  assert.equal(withWorkspace.kind, 'event');
  if (withWorkspace.kind === 'event') {
    assert.equal(withWorkspace.event.session_id, null);
    assert.equal(withWorkspace.event.session_quality, 'workspace');
  }
  const withoutWorkspace = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(withoutWorkspace.kind, 'event');
  if (withoutWorkspace.kind === 'event') {
    assert.equal(withoutWorkspace.event.session_id, null);
    assert.equal(withoutWorkspace.event.session_quality, 'unknown');
  }
});

test('missing / unresolvable cwd -> null cwd + status, never a guessed path', () => {
  const missing = codexHookToEvent(
    prePayload({ cwd: '/tmp/p035-t008-definitely-not-here-xyz' }),
    { now: () => FIXED_NOW },
  );
  assert.equal(missing.kind, 'event');
  if (missing.kind === 'event') {
    assert.equal(missing.event.cwd, null);
    assert.equal(missing.event.cwd_key, null);
    assert.equal(missing.event.cwd_status, 'missing');
    assert.equal(missing.event.repo_root, null);
    assert.equal(missing.event.repo_root_status, 'unavailable');
  }
  const noCwd = prePayload();
  delete noCwd['cwd'];
  const absent = codexHookToEvent(noCwd, { now: () => FIXED_NOW });
  assert.equal(absent.kind, 'event');
  if (absent.kind === 'event') {
    assert.equal(absent.event.cwd, null);
    assert.equal(absent.event.cwd_status, 'invalid');
  }
});

test('non-shell tools, unknown hook events and bad stdin are ignored, never fatal', () => {
  assert.deepEqual(
    codexHookToEvent(prePayload({ tool_name: 'Read' })),
    { kind: 'ignored', reason: 'non-shell tool ignored: Read' },
  );
  const unknownEvent = codexHookToEvent(
    prePayload({ hook_event_name: 'PermissionRequest' }),
  );
  assert.equal(unknownEvent.kind, 'ignored');
  assert.deepEqual(codexHookToEvent('not an object'), {
    kind: 'ignored',
    reason: 'hook payload is not a JSON object',
  });
  assert.deepEqual(codexHookToEvent(prePayload({ tool_name: '' })), {
    kind: 'ignored',
    reason: 'missing tool_name',
  });
  const badJson = codexHookStdinToEvent('{not json', { now: () => FIXED_NOW });
  assert.deepEqual(badJson, {
    kind: 'ignored',
    reason: 'hook stdin is not valid JSON',
  });
  // exec_command (unified exec) is observed, like Bash.
  const execTool = codexHookToEvent(prePayload({ tool_name: 'exec_command' }), {
    now: () => FIXED_NOW,
  });
  assert.equal(execTool.kind, 'event');
});

test('adapter never mutates its input object (read-only hook)', () => {
  const payload = prePayload({ tool_input: { command: 'ls' } });
  deepFreeze(payload);
  const before = JSON.stringify(payload);
  const result = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(result.kind, 'event');
  assert.equal(JSON.stringify(payload), before);
});

test('event carries exactly the frozen keys and no forbidden field', () => {
  const result = codexHookToEvent(
    prePayload({
      tool_input: { command: 'cd /tmp/p035-t008-never-store-xyz' },
      // A stray tool_response on a Pre must never leak into the event.
      tool_response: { output: 'synthetic output, never persisted' },
    }),
    { now: () => FIXED_NOW },
  );
  assert.equal(result.kind, 'event');
  if (result.kind !== 'event') return;
  assert.deepEqual(Object.keys(result.event).sort(), EVENT_KEYS);
  const serialized = JSON.stringify(result.event);
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.ok(!serialized.includes(`"${field}":`), `forbidden key ${field}`);
  }
  // The raw command text itself never appears in the event.
  assert.ok(!serialized.includes('cd /tmp/p035-t008-never-store-xyz'));
  assert.ok(!serialized.includes('never-store-xyz'));
  assert.ok(!serialized.includes('synthetic output, never persisted'));
  assert.ok(!serialized.includes('tool_response'));
});

test('Post is a no-op in the store: Pre persists once, its Post writes nothing', async () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-postnoop-'));
  try {
    const pre = await runCodexHookMain(JSON.stringify(prePayload()), {
      storeDir,
      now: () => FIXED_NOW,
    });
    assert.equal(pre.status, 'event');
    assert.equal(pre.storedEvent?.sequence, 1);
    // Same call's Post: ignored, store unchanged, exit_code NOT merged
    // (the store is append-only; see src/adapters/codex.ts header).
    const post = await runCodexHookMain(
      JSON.stringify(postPayload({ exit_code: 0, duration_ms: 42 })),
      { storeDir, now: () => FIXED_NOW },
    );
    assert.equal(post.status, 'ignored');
    assert.equal(post.storedEvent, undefined);
    const store = new JsonlStore(storeDir);
    const read = await store.readEvents();
    assert.equal(read.records.length, 1);
    assert.equal(read.records[0]?.tool_call_id, 'call_synth_t008_001');
    assert.equal(read.records[0]?.exit_code, null);
    assert.equal(read.records[0]?.duration_ms, null);
    // A Post with no Pre at all is likewise ignored and writes nothing.
    const orphan = await runCodexHookMain(
      JSON.stringify(postPayload({ tool_use_id: 'call_synth_t008_never_seen' })),
      { storeDir, now: () => FIXED_NOW },
    );
    assert.equal(orphan.status, 'ignored');
    assert.equal((await store.readEvents()).records.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('snapshot fallback: workspace-level events, no session faked', () => {
  const gitDir = makeGitDir();
  const missing = '/tmp/p035-t008-definitely-not-here-xyz';
  const dirs = [gitDir, join(gitDir, 'sub'), missing];
  const before = [...dirs];
  const events = collectWorkspaceSnapshot(dirs, {
    workspaceId: 'ws_synth_001',
    now: () => FIXED_NOW,
  });
  assert.deepEqual(dirs, before);
  assert.equal(events.length, 3);
  for (const e of events) {
    assert.equal(e.schema, 'runscope.event/v1');
    assert.equal(e.adapter, 'codex');
    assert.equal(e.workspace_id, 'ws_synth_001');
    assert.equal(e.session_id, null);
    assert.equal(e.session_quality, 'workspace');
    assert.equal(e.tool_call_id, null);
    assert.equal(e.os_pid, null);
    assert.equal(e.command_kind, 'UNKNOWN');
    assert.equal(e.command_family, 'unknown');
    assert.equal(e.exit_code, null);
    assert.equal(e.duration_ms, null);
    assert.equal(e.timestamp, '2026-11-30T01:50:00.000Z');
  }
  assert.equal(events[0]?.cwd, gitDir);
  assert.equal(events[0]?.repo_root, gitDir);
  assert.equal(events[1]?.cwd, join(gitDir, 'sub'));
  assert.equal(events[2]?.cwd, null);
  assert.equal(events[2]?.cwd_status, 'missing');
  // Snapshot events are distinct records (unique ids).
  const ids = new Set(events.map((e) => e.event_id));
  assert.equal(ids.size, 3);
  rmSync(gitDir, { recursive: true, force: true });
});

test('listWorkspaceDirectories returns root first, then immediate subdirs', () => {
  const gitDir = makeGitDir();
  try {
    mkdirSync(join(gitDir, 'b'));
    writeFileSync(join(gitDir, 'a-file.txt'), 'x', 'utf8');
    const dirs = listWorkspaceDirectories(gitDir);
    assert.deepEqual(dirs, [gitDir, join(gitDir, 'b'), join(gitDir, 'sub')]);
    assert.deepEqual(listWorkspaceDirectories(gitDir, { maxEntries: 2 }), [
      gitDir,
      join(gitDir, 'b'),
    ]);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('runCodexHookMain persists one event to the store with a real sequence', async () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008-store-'));
  try {
    const result = await runCodexHookMain(JSON.stringify(prePayload()), {
      storeDir,
      now: () => FIXED_NOW,
    });
    assert.equal(result.status, 'event');
    assert.equal(result.storedEvent?.sequence, 1);
    const store = new JsonlStore(storeDir);
    const read = await store.readEvents();
    assert.equal(read.records.length, 1);
    assert.equal(read.records[0]?.tool_call_id, 'call_synth_t008_001');
    assert.equal(read.records[0]?.command_kind, 'PATH_PROBE');
    const serialized = readFileSync(join(storeDir, 'events.jsonl'), 'utf8');
    for (const field of FORBIDDEN_PERSISTED_FIELDS) {
      assert.ok(!serialized.includes(`"${field}":`), `forbidden key ${field}`);
    }
    // Ignored input writes nothing and never throws.
    const ignored = await runCodexHookMain('{bad json', { storeDir });
    assert.equal(ignored.status, 'ignored');
    const read2 = await store.readEvents();
    assert.equal(read2.records.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});

/**
 * End-to-end one-call-one-event invariant (P035-T008-FIX). Feeds one
 * entry per REAL tool call through `runCodexHookMain` exactly as
 * Codex emits it (a `PreToolUse` hook process, then a separate
 * `PostToolUse` hook process), into a real store, and returns the
 * stored events. Every call contributes exactly one stored event
 * (its Pre); every Post returns `ignored` and writes nothing.
 * Timestamps tick 1s per hook invocation, inside the 90s probe window.
 */
async function feedCallsThroughHooks(
  storeDir: string,
  calls: Array<{ command: string; cwd: string; toolUseId: string }>,
): Promise<RunScopeEvent[]> {
  let ms = Date.UTC(2026, 10, 30, 3, 0, 0);
  const tick = () => new Date((ms += 1000));
  for (const call of calls) {
    const pre = await runCodexHookMain(
      JSON.stringify({
        hook_event_name: 'PreToolUse',
        session_id: 'thr_synth_t008_e2e',
        tool_use_id: call.toolUseId,
        tool_name: 'Bash',
        cwd: call.cwd,
        tool_input: { command: call.command },
      }),
      { storeDir, now: tick },
    );
    assert.equal(pre.status, 'event', `Pre for ${call.command}`);
    const post = await runCodexHookMain(
      JSON.stringify({
        hook_event_name: 'PostToolUse',
        session_id: 'thr_synth_t008_e2e',
        tool_use_id: call.toolUseId,
        tool_name: 'Bash',
        cwd: call.cwd,
        tool_input: { command: call.command },
        tool_response: { output: 'synthetic output, never persisted' },
        exit_code: 0,
      }),
      { storeDir, now: tick },
    );
    assert.equal(post.status, 'ignored', `Post for ${call.command}`);
  }
  const store = new JsonlStore(storeDir);
  const { records } = await store.readEvents();
  assert.equal(records.length, calls.length, 'one stored event per real call');
  return records;
}

test('e2e: 1x cd (Pre+Post) + 1x pwd (Pre+Post, cd persisted) -> 0 findings', async () => {
  const gitDir = makeGitDir();
  mkdirSync(join(gitDir, 'src'));
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-cd-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'cd src', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: join(gitDir, 'src'), toolUseId: 'call_e2e_002' },
    ]);
    assert.deepEqual(
      events.map((e) => e.command_kind),
      ['CD_INTENT', 'PATH_PROBE'],
    );
    // The cd persisted (next call starts in base/src, the n-08
    // pattern), so the frozen analyzer reports nothing. Before the
    // fix the cd's own Post compared against its Pre produced one
    // spurious CD_NOT_PERSISTED here.
    assert.deepEqual(analyzeEvents(events).findings, []);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: 2x pwd (Pre+Post each) -> 0 findings, no PATH_PROBE_LOOP', async () => {
  const gitDir = makeGitDir();
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-pwd2-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
    ]);
    assert.equal(events.length, 2);
    assert.deepEqual(analyzeEvents(events).findings, []);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: 3x pwd (Pre+Post each) -> exactly 1 PATH_PROBE_LOOP, 3-event witness', async () => {
  const gitDir = makeGitDir();
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-pwd3-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_003' },
    ]);
    assert.equal(events.length, 3);
    const { findings } = analyzeEvents(events);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule_id, 'PATH_PROBE_LOOP');
    assert.deepEqual(
      findings[0]?.event_ids,
      events.map((e) => e.event_id),
      'witness is exactly the 3 real pwd events',
    );
    assert.equal(
      (findings[0]?.evidence as { probe_count?: number }).probe_count,
      3,
    );
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: all-base 1x cd + 1x pwd -> exactly 1 CD_NOT_PERSISTED (frozen ab-01 true positive)', async () => {
  // Documented boundary, NOT a second defect: when the next call
  // really does start from the pre-cd base cwd, the frozen analyzer
  // MUST report CD_NOT_PERSISTED (fixture ab-01 expects exactly
  // this). The fix removes the DUPLICATE — the cd Pre compared
  // against its own Post (2 findings before, 1 after) — not the
  // detection itself. If this ever reports 0 or 2, either the
  // adapter duplicates again or the frozen analyzer was changed.
  const gitDir = makeGitDir();
  mkdirSync(join(gitDir, 'src'));
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-cdbase-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'cd src', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
    ]);
    assert.equal(events.length, 2);
    const { findings } = analyzeEvents(events);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule_id, 'CD_NOT_PERSISTED');
    assert.deepEqual(
      findings[0]?.event_ids,
      events.map((e) => e.event_id),
    );
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('hook executable: unwritable store still exits 0 with empty stdout but a stderr diagnostic (F-13)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'p035-t013fix04-hookdiag-'));
  try {
    // A regular file where the store directory should be: creating the
    // store directory under it fails (ENOTDIR) no matter the uid, so
    // the failure is reproducible even when run as root (chmod 000
    // would not block root). This is the "store directory not writable"
    // case from the F-13 card.
    const blocker = join(tmp, 'blocker-file');
    writeFileSync(blocker, 'not a directory\n');
    const badStore = join(blocker, 'store');
    const run = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: JSON.stringify(prePayload()),
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: badStore },
    });
    // The hook must never block Codex: exit 0, stdout empty — but the
    // lost event must leave a diagnostic on stderr instead of vanishing.
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.match(run.stderr, /runscope codex hook: failed to persist/i);
    assert.equal(existsSync(join(badStore, 'events.jsonl')), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('hook executable: exit 0, empty stdout, event persisted (end-to-end)', () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008-hookexec-'));
  try {
    const run = spawnSync(
      process.execPath,
      [ADAPTER_PATH],
      {
        input: JSON.stringify(prePayload()),
        encoding: 'utf8',
        env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
      },
    );
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, '');
    assert.equal(existsSync(join(storeDir, 'events.jsonl')), true);
    const lines = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines.length, 1);
    const stored = JSON.parse(lines[0] as string) as Record<string, unknown>;
    assert.equal(stored['tool_call_id'], 'call_synth_t008_001');
    assert.equal(stored['session_quality'], 'exact');
    assert.equal(stored['sequence'], 1);
    // Malformed stdin still exits 0 with empty stdout (never blocks Codex).
    const bad = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: '{bad json',
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
    });
    assert.equal(bad.status, 0);
    assert.equal(bad.stdout, '');
    const lines2 = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines2.length, 1);
    // Same call's PostToolUse as a separate hook process: exit 0,
    // empty stdout, and STILL one stored event (Post is a no-op).
    const post = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: JSON.stringify(postPayload()),
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
    });
    assert.equal(post.status, 0);
    assert.equal(post.stdout, '');
    const lines3 = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines3.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});
````
--- END FILE: tests/unit/codex-adapter.test.ts ---

### 23. `tests/unit/command-classifier.test.ts`

- SHA-256：`4b9cc0fee3602663ec2c549337a99c1fe3fba00906498de019b2bd748024e039`
- 字节：12480

--- START FILE: tests/unit/command-classifier.test.ts (SHA-256: 4b9cc0fee3602663ec2c549337a99c1fe3fba00906498de019b2bd748024e039) ---
````typescript
/**
 * P035-T005 command classifier tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run with `node --test tests/unit/command-classifier.test.ts` or via
 * `npm test` (which runs the whole committed unit suite).
 *
 * Coverage contract (task card): every allowlist item's positive case;
 * negative cases with arguments / pipes / variables / command
 * substitution (must be UNKNOWN/OTHER, never PATH_PROBE/CD_INTENT);
 * empty and blank input; case boundaries (`PWD`, `CD` in POSIX must not
 * be misclassified); and the privacy invariant (the raw command never
 * appears in the result, and classifying writes nothing to disk).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyCommand } from '../../src/core/command-classifier.ts';
import type { CommandClassification } from '../../src/core/command-classifier.ts';
import type { CommandFamily, CommandKind } from '../../src/core/types.ts';

/** The 11-value family allowlist (PROJECT_BOOK §7.1; types.ts). */
const FAMILIES: readonly CommandFamily[] = [
  'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
  'cd', 'Set-Location', 'Push-Location', 'other', 'unknown',
];

/** Table-driven cases: [input, expected kind, expected family]. */
type Case = [string, CommandKind, CommandFamily];

const PATH_PROBE_CASES: Case[] = [
  // Bare probes, POSIX.
  ['pwd', 'PATH_PROBE', 'pwd'],
  ['  pwd  ', 'PATH_PROBE', 'pwd'],
  ['\tpwd\t', 'PATH_PROBE', 'pwd'],
  ['pwd -P', 'PATH_PROBE', 'pwd'],
  ['pwd  -P', 'PATH_PROBE', 'pwd'],
  ['ls', 'PATH_PROBE', 'ls'],
  ['  ls', 'PATH_PROBE', 'ls'],
  ['dir', 'PATH_PROBE', 'dir'],
  // PowerShell probes, canonical spelling.
  ['Get-Location', 'PATH_PROBE', 'Get-Location'],
  ['gl', 'PATH_PROBE', 'gl'],
  ['Get-ChildItem', 'PATH_PROBE', 'Get-ChildItem'],
  // PowerShell is case-insensitive, so folded cmdlet spellings count.
  ['get-location', 'PATH_PROBE', 'Get-Location'],
  ['GET-LOCATION', 'PATH_PROBE', 'Get-Location'],
  ['Get-location', 'PATH_PROBE', 'Get-Location'],
  ['GL', 'PATH_PROBE', 'gl'],
  ['Gl', 'PATH_PROBE', 'gl'],
  ['get-childitem', 'PATH_PROBE', 'Get-ChildItem'],
  ['GET-CHILDITEM', 'PATH_PROBE', 'Get-ChildItem'],
];

const CD_INTENT_CASES: Case[] = [
  // POSIX cd + literal path.
  ['cd /tmp', 'CD_INTENT', 'cd'],
  ['  cd /tmp  ', 'CD_INTENT', 'cd'],
  ['cd ..', 'CD_INTENT', 'cd'],
  ['cd .', 'CD_INTENT', 'cd'],
  ['cd /', 'CD_INTENT', 'cd'],
  ['cd apps/web', 'CD_INTENT', 'cd'],
  ['cd relative/path', 'CD_INTENT', 'cd'],
  ['cd /tmp/foo/', 'CD_INTENT', 'cd'],
  ['cd /tmp/my-dir_1', 'CD_INTENT', 'cd'],
  ['cd /tmp/a~b', 'CD_INTENT', 'cd'],
  // POSIX cd -- : option-looking names become literal paths.
  ['cd -- /tmp', 'CD_INTENT', 'cd'],
  ['cd -- -weird', 'CD_INTENT', 'cd'],
  ['cd -- -P', 'CD_INTENT', 'cd'],
  ['cd -- --', 'CD_INTENT', 'cd'],
  // Windows-style paths (backslash is part of the path, not an escape,
  // when the token is drive-absolute or UNC).
  ['cd C:\\Users\\sam', 'CD_INTENT', 'cd'],
  ['cd C:\\', 'CD_INTENT', 'cd'],
  // PowerShell Set-/Push-Location + literal path.
  ['Set-Location /tmp', 'CD_INTENT', 'Set-Location'],
  ['set-location C:\\Users\\sam', 'CD_INTENT', 'Set-Location'],
  ['SET-LOCATION /tmp', 'CD_INTENT', 'Set-Location'],
  ['Push-Location /tmp', 'CD_INTENT', 'Push-Location'],
  ['push-location ..', 'CD_INTENT', 'Push-Location'],
  ['PUSH-LOCATION /tmp', 'CD_INTENT', 'Push-Location'],
  ['Set-Location C:\\', 'CD_INTENT', 'Set-Location'],
  ['Set-Location \\\\server\\share', 'CD_INTENT', 'Set-Location'],
  ['Set-Location HKLM:\\Software', 'CD_INTENT', 'Set-Location'],
];

const OTHER_CASES: Case[] = [
  // Probes with arguments are NOT probes — but still simple commands.
  ['ls /some/path', 'OTHER', 'ls'],
  ['ls -la', 'OTHER', 'ls'],
  ['ls -a /tmp', 'OTHER', 'ls'],
  ['pwd -L', 'OTHER', 'pwd'],
  ['pwd -p', 'OTHER', 'pwd'],
  ['pwd -P -L', 'OTHER', 'pwd'],
  ['pwd -- -P', 'OTHER', 'pwd'],
  ['dir /w', 'OTHER', 'dir'],
  ['Get-Location -Stack', 'OTHER', 'Get-Location'],
  ['gl -Stack', 'OTHER', 'gl'],
  ['Get-ChildItem -Recurse', 'OTHER', 'Get-ChildItem'],
  ['get-location -PSProvider FileSystem', 'OTHER', 'Get-Location'],
  // Bare cd / Set-Location / Push-Location: no literal path given.
  ['cd', 'OTHER', 'cd'],
  ['cd --', 'OTHER', 'cd'],
  ['Set-Location', 'OTHER', 'Set-Location'],
  ['Push-Location', 'OTHER', 'Push-Location'],
  // cd forms that are not literal paths (option, tilde, quotes, extra arg).
  ['cd -', 'OTHER', 'cd'],
  ['cd -P /tmp', 'OTHER', 'cd'],
  ['cd ~/projects', 'OTHER', 'cd'],
  ['cd ~user', 'OTHER', 'cd'],
  ['cd "/tmp/foo"', 'OTHER', 'cd'],
  ["cd '/tmp/foo'", 'OTHER', 'cd'],
  ['cd /tmp/foo bar', 'OTHER', 'cd'],
  ['cd foo\\', 'OTHER', 'cd'],
  ['cd %USERPROFILE%', 'OTHER', 'cd'],
  // PowerShell named parameters are not the positional literal form.
  ['Set-Location -Path /tmp', 'OTHER', 'Set-Location'],
  ['Set-Location -LiteralPath /tmp', 'OTHER', 'Set-Location'],
  ['Push-Location -StackName x /tmp', 'OTHER', 'Push-Location'],
  ['Set-Location -- /tmp', 'OTHER', 'Set-Location'],
  // Case boundary: POSIX words are case-sensitive — these are not the
  // POSIX commands at all, so they fall to OTHER/other, never a probe
  // or cd intent with a POSIX family.
  ['PWD', 'OTHER', 'other'],
  ['CD /tmp', 'OTHER', 'other'],
  ['LS', 'OTHER', 'other'],
  ['DIR', 'OTHER', 'other'],
  ['Pwd', 'OTHER', 'other'],
  ['Cd /tmp', 'OTHER', 'other'],
  // Unknown command words are simple commands, not on the allowlist.
  ['git status', 'OTHER', 'other'],
  ['npm test', 'OTHER', 'other'],
  ['echo hello', 'OTHER', 'other'],
  ['foobar', 'OTHER', 'other'],
  ['pwdx', 'OTHER', 'other'],
  ['cdx /tmp', 'OTHER', 'other'],
  ['Get-Locationx', 'OTHER', 'other'],
  ['~/x', 'OTHER', 'other'],
];

const UNKNOWN_CASES: Case[] = [
  // Empty / blank input.
  ['', 'UNKNOWN', 'unknown'],
  ['   ', 'UNKNOWN', 'unknown'],
  ['\t\n ', 'UNKNOWN', 'unknown'],
  // Pipelines, separators, redirections, backgrounding.
  ['pwd && ls', 'UNKNOWN', 'pwd'],
  ['ls | head', 'UNKNOWN', 'ls'],
  ['ls /some/path | head', 'UNKNOWN', 'ls'],
  ['pwd; ls', 'UNKNOWN', 'pwd'],
  ['ls > /tmp/out', 'UNKNOWN', 'ls'],
  ['ls 2>/dev/null', 'UNKNOWN', 'ls'],
  ['cd /tmp && ls', 'UNKNOWN', 'cd'],
  ['cd /tmp; pwd', 'UNKNOWN', 'cd'],
  ['pwd & ls', 'UNKNOWN', 'pwd'],
  ['Get-Location | Format-Table', 'UNKNOWN', 'Get-Location'],
  // Variable expansion, command substitution, globs, comments.
  ['cd $HOME', 'UNKNOWN', 'cd'],
  ['cd ${HOME}/x', 'UNKNOWN', 'cd'],
  ['cd $(pwd)', 'UNKNOWN', 'cd'],
  ['cd `pwd`', 'UNKNOWN', 'cd'],
  ['ls $HOME', 'UNKNOWN', 'ls'],
  ['ls *.ts', 'UNKNOWN', 'ls'],
  ['cd /tmp/*.txt', 'UNKNOWN', 'cd'],
  ['cd -- $HOME', 'UNKNOWN', 'cd'],
  ['Set-Location $HOME', 'UNKNOWN', 'Set-Location'],
  ['ls # comment', 'UNKNOWN', 'ls'],
  ['# just a comment', 'UNKNOWN', 'unknown'],
  // Multi-line input is never a single simple command.
  ['cd /tmp\nls', 'UNKNOWN', 'cd'],
  ['pwd\nls', 'UNKNOWN', 'pwd'],
  ['cd /tmp\r\nls', 'UNKNOWN', 'cd'],
  ['ls \n ls', 'UNKNOWN', 'ls'],
  // Unparseable as a command at all.
  ['$(pwd)', 'UNKNOWN', 'unknown'],
  ['`pwd`', 'UNKNOWN', 'unknown'],
  ['(pwd)', 'UNKNOWN', 'unknown'],
  ['{ pwd; }', 'UNKNOWN', 'unknown'],
];

const ALL_CASES: Case[] = [
  ...PATH_PROBE_CASES,
  ...CD_INTENT_CASES,
  ...OTHER_CASES,
  ...UNKNOWN_CASES,
];

for (const [input, kind, family] of ALL_CASES) {
  test(`classify ${JSON.stringify(input)} -> ${kind}/${family}`, () => {
    assert.deepEqual(classifyCommand(input), { kind, family });
  });
}

test('allowlist: every result family is one of the 11 frozen values', () => {
  const corpus: string[] = [
    ...ALL_CASES.map(([input]) => input),
    'pwd -P -P', 'ls --help', 'cd -- --help', 'Get-Location -Verbose',
    'Set-Location -WhatIf', 'unknown-cmd --flag', '', '   ', 'a;b',
    'echo $((1+2))', 'cd /tmp\tfoo', 'ls\t-a',
  ];
  for (const input of corpus) {
    const result = classifyCommand(input);
    assert.ok(
      (FAMILIES as readonly string[]).includes(result.family),
      `${JSON.stringify(input)} produced non-allowlist family ${result.family}`,
    );
    assert.ok(
      (['PATH_PROBE', 'CD_INTENT', 'OTHER', 'UNKNOWN'] as readonly string[]).includes(result.kind),
      `${JSON.stringify(input)} produced unknown kind ${result.kind}`,
    );
  }
});

test('kind/family pairing: probes only carry probe families, cd only cd families', () => {
  const probeFamilies: CommandFamily[] = [
    'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
  ];
  const cdFamilies: CommandFamily[] = ['cd', 'Set-Location', 'Push-Location'];
  for (const [input, kind, family] of ALL_CASES) {
    if (kind === 'PATH_PROBE') {
      assert.ok(
        (probeFamilies as readonly string[]).includes(family),
        `${JSON.stringify(input)}: PATH_PROBE with family ${family}`,
      );
    }
    if (kind === 'CD_INTENT') {
      assert.ok(
        (cdFamilies as readonly string[]).includes(family),
        `${JSON.stringify(input)}: CD_INTENT with family ${family}`,
      );
    }
  }
});

test('case boundary: POSIX PWD/CD/LS/DIR never become a probe or cd intent', () => {
  for (const input of ['PWD', 'PWD -P', 'CD /tmp', 'CD -- /tmp', 'LS', 'LS -la', 'DIR', 'DIR /w', 'Pwd', 'Cd /tmp']) {
    const result = classifyCommand(input);
    assert.notEqual(result.kind, 'PATH_PROBE', input);
    assert.notEqual(result.kind, 'CD_INTENT', input);
    assert.equal(result.family, 'other', input);
  }
});

test('determinism: same input always gives the same result object', () => {
  for (const input of ['pwd', 'cd /tmp', 'ls /x', 'pwd && ls', '', 'Get-Location']) {
    assert.deepEqual(classifyCommand(input), classifyCommand(input));
  }
});

test('non-string input is UNKNOWN/unknown (defensive, for untyped JS callers)', () => {
  const bad = [null, undefined, 42, {}, ['pwd']] as unknown as string[];
  for (const input of bad) {
    assert.deepEqual(classifyCommand(input), { kind: 'UNKNOWN', family: 'unknown' });
  }
});

test('privacy: the result never contains the raw command text', () => {
  const marker = 'RUNSCOPE_T005_MARKER_7f3a9_secret_path';
  const inputs = [
    `cd /tmp/${marker}`,
    `ls /some/${marker}`,
    `pwd && echo ${marker}`,
    `Set-Location C:\\${marker}`,
  ];
  for (const input of inputs) {
    const result: CommandClassification = classifyCommand(input);
    assert.deepEqual(Object.keys(result).sort(), ['family', 'kind']);
    assert.ok(
      !JSON.stringify(result).includes(marker),
      `result leaks raw command for ${JSON.stringify(input)}`,
    );
  }
});

test('privacy: classifying writes nothing to disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runscope-t005-'));
  try {
    const before = readdirSync(dir).sort();
    const marker = 'RUNSCOPE_T005_MARKER_7f3a9_secret_path';
    for (const input of [
      'pwd', `cd /tmp/${marker}`, 'ls /x', 'pwd && ls',
      'Set-Location C:\\Users\\sam', '',
    ]) {
      classifyCommand(input);
    }
    const after = readdirSync(dir).sort();
    assert.deepEqual(after, before, 'classifier created files in the temp dir');
    // The marker must not be findable in any file the classifier could
    // have written (there should be no files at all).
    assert.equal(after.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('privacy: classifier source imports no fs, shell, or network module', () => {
  const source = readFileSync(
    new URL('../../src/core/command-classifier.ts', import.meta.url),
    'utf8',
  );
  // No import may name anything but the frozen types module, and no
  // shell / file / network API name may appear. (A bare `exec(` is NOT
  // checked: `RegExp.exec(` is legitimate and used by leadingWord.)
  const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(imports, ['./types.ts']);
  for (const forbidden of [
    'node:fs', 'node:child_process', 'node:net', 'node:http',
    'writeFile', 'appendFile', 'execSync', 'execFile', 'spawnSync',
    'fetch(', 'require(',
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `classifier source must not contain ${forbidden}`,
    );
  }
  assert.ok(source.includes("from './types.ts'"), 'classifier must consume frozen types');
});
````
--- END FILE: tests/unit/command-classifier.test.ts ---

### 24. `tests/unit/path-normalize.test.ts`

- SHA-256：`5980d72d462b83e6b6d599816163c74e63afc655fa2204385e325e279880021e`
- 字节：10752

--- START FILE: tests/unit/path-normalize.test.ts (SHA-256: 5980d72d462b83e6b6d599816163c74e63afc655fa2204385e325e279880021e) ---
````typescript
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
  assert.equal(out.cwd_key, sub);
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
  symlinkSync(real, link);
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
  // Relative Windows path with no baseDir on a POSIX host: cannot resolve
  // without guessing -> null (invalid at the resolveCwd level).
  assert.equal(resolveDisplayPath('proj\\sub', { platform: 'win32' }), null);
  assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'invalid');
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
````
--- END FILE: tests/unit/path-normalize.test.ts ---

### 25. `tests/unit/privacy.test.ts`

- SHA-256：`aae68061719f483c8fd89e9a193582f1772a808c8103a29d57455d096f5112ea`
- 字节：11224

--- START FILE: tests/unit/privacy.test.ts (SHA-256: aae68061719f483c8fd89e9a193582f1772a808c8103a29d57455d096f5112ea) ---
````typescript
/**
 * P035-T004 privacy tests: raw command / output / env / transcript must
 * NEVER reach disk.
 *
 * These are not type-level assertions: every test writes real files into
 * a fresh `fs.mkdtemp` directory, then reads the bytes back and scans
 * them for the forbidden keys AND for the secret values themselves.
 * A test that only checked types would pass even if the store wrote the
 * raw command — these tests would fail.
 *
 * Run: `node --test tests/unit/store.test.ts tests/unit/privacy.test.ts`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_SCHEMA, FINDING_SCHEMA, FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import type { RunScopeEvent, RunScopeFinding } from '../../src/core/types.ts';
import { createDefaultConfig } from '../../src/store/config.ts';
import { pruneStore } from '../../src/store/retention.ts';
import {
  ForbiddenFieldError,
  JsonlStore,
  configPath,
  eventsPath,
  findingsPath,
  indexPath,
  scanSerializedForForbiddenFields,
} from '../../src/store/jsonl.ts';

async function tempDir(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'runscope-t004-privacy-'));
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
    duration_ms: 4,
    sequence: 1,
    ...overrides,
  };
}

function makeFinding(overrides: Partial<RunScopeFinding> = {}): RunScopeFinding {
  return {
    schema: FINDING_SCHEMA,
    finding_id: 'finding_01',
    rule_id: 'PATH_PROBE_LOOP',
    severity: 'warning',
    session_id: 'session_9f2abc',
    event_ids: ['evt_004', 'evt_005', 'evt_006'],
    cwd: '/work/monorepo',
    evidence: { probe_count: 3, window_seconds: 4, same_cwd: true },
    confidence: 'deterministic_rule',
    message: '同一可靠 session 在同一目录连续执行了 3 次路径探测。',
    ...overrides,
  };
}

/** Scan raw file bytes for every forbidden key in `"field":` form. */
function assertNoForbiddenKeysInText(text: string, where: string): void {
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.ok(
      !text.includes(`"${field}"`),
      `${where} contains forbidden key "${field}"`,
    );
  }
  assert.deepEqual(scanSerializedForForbiddenFields(text), []);
}

/** Scan every file in a store directory (records, index, config, export). */
async function assertStoreDirClean(dir: string): Promise<void> {
  for (const name of await readdir(dir)) {
    if (name.includes('.tmp-')) continue;
    const text = await readFile(join(dir, name), 'utf8');
    assertNoForbiddenKeysInText(text, name);
  }
}

// The "secrets" below are synthetic markers, unique per test run, so a
// scan hit can only come from the store writing them — never from a
// fixture that happens to contain the same string.
const SECRET_COMMAND = 'rm -rf /secret-marker-9f2a7c';
const SECRET_OUTPUT = 'stdout-marker-9f2a7c: AKIAIOSFODNN7EXAMPLE';
const SECRET_ENV = 'env-marker-9f2a7c: ghp_secretvalue123';

test('privacy: appended events on disk contain no forbidden key and no raw command/output/env value', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02', command_kind: 'OTHER', command_family: 'other' }));
  await store.appendFinding(makeFinding());

  const eventsText = await readFile(eventsPath(dir), 'utf8');
  assertNoForbiddenKeysInText(eventsText, 'events.jsonl');
  const findingsText = await readFile(findingsPath(dir), 'utf8');
  assertNoForbiddenKeysInText(findingsText, 'findings.jsonl');
  await assertStoreDirClean(dir);
});

test('privacy: append of a record carrying command_text is refused and the file is byte-identical', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  const before = await readFile(eventsPath(dir), 'utf8');

  const dirty = {
    ...makeEvent({ event_id: 'evt_dirty' }),
    command_text: SECRET_COMMAND,
    stdout: SECRET_OUTPUT,
    env: { AWS_SECRET_ACCESS_KEY: SECRET_ENV },
  } as unknown as RunScopeEvent;
  await assert.rejects(
    store.appendEvent(dirty),
    (error: unknown) =>
      error instanceof ForbiddenFieldError &&
      error.fields.includes('command_text') &&
      error.fields.includes('stdout') &&
      error.fields.includes('env'),
  );
  // Nothing was appended, nothing was stripped-and-written: identical bytes.
  assert.equal(await readFile(eventsPath(dir), 'utf8'), before);
  const text = await readFile(eventsPath(dir), 'utf8');
  assert.ok(!text.includes(SECRET_COMMAND));
  assert.ok(!text.includes(SECRET_OUTPUT));
  assert.ok(!text.includes(SECRET_ENV));
  assert.ok(!text.includes('evt_dirty'));
});

test('privacy: each forbidden field alone is refused (all six, one at a time)', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    const dirty = {
      ...makeEvent({ event_id: `evt_${field}` }),
      [field]: 'marker-value',
    } as unknown as RunScopeEvent;
    await assert.rejects(store.appendEvent(dirty), ForbiddenFieldError);
  }
  // No dirty record ever reached the file (the file was never created).
  const text = await readFile(eventsPath(dir), 'utf8').catch(() => '');
  assert.equal(text, '');
  assert.ok(!text.includes('marker-value'));
});

test('privacy: a nested forbidden key (inside finding evidence) is refused, not stripped', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const dirty = {
    ...makeFinding({ finding_id: 'finding_dirty' }),
    evidence: { probe_count: 3, window_seconds: 4, same_cwd: true, transcript: 'full chat transcript marker' },
  } as unknown as RunScopeFinding;
  await assert.rejects(
    store.appendFinding(dirty),
    (error: unknown) =>
      error instanceof ForbiddenFieldError && error.fields.includes('transcript'),
  );
  const text = await readFile(findingsPath(dir), 'utf8').catch(() => '');
  assert.ok(!text.includes('finding_dirty'));
  assert.ok(!text.includes('full chat transcript marker'));
});

test('privacy: a prompt carried on an event is refused even when it is the only extra field', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const dirty = {
    ...makeEvent(),
    prompt: 'user prompt marker: deploy the secret key',
  } as unknown as RunScopeEvent;
  await assert.rejects(store.appendEvent(dirty), ForbiddenFieldError);
  const text = await readFile(eventsPath(dir), 'utf8').catch(() => '');
  assert.ok(!text.includes('user prompt marker'));
});

test('privacy: serialized scan does not false-positive on a value that merely contains a forbidden word', () => {
  // A cwd that happens to contain the word "env" is a VALUE, not a key.
  const clean = JSON.stringify(makeEvent({ cwd: '/home/env-user/work', cwd_key: '/home/env-user/work' }));
  assert.deepEqual(scanSerializedForForbiddenFields(clean), []);
  // But a real nested key is caught.
  const dirty = '{"schema":"runscope.event/v1","env":{"X":"1"}}';
  assert.deepEqual(scanSerializedForForbiddenFields(dirty), ['env']);
});

test('privacy: config file on disk never contains a privacy-on value; saving one is refused', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.saveConfig(createDefaultConfig());
  const before = await readFile(configPath(dir), 'utf8');
  assert.ok(before.includes('"store_command_text": false'));
  assert.ok(!before.includes('"store_command_text": true'));

  const privacyOn = JSON.parse(JSON.stringify(createDefaultConfig())) as Record<string, unknown>;
  (privacyOn['capture'] as Record<string, unknown>)['store_environment'] = true;
  await assert.rejects(store.saveConfig(privacyOn as never), /refusing to save invalid config/);
  assert.equal(await readFile(configPath(dir), 'utf8'), before);
  await assertStoreDirClean(dir);
});

test('privacy: export file scanned on disk contains no forbidden key or secret value', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendFinding(makeFinding());
  const dest = join(dir, 'export.jsonl');
  await store.exportRedacted(dest);
  const text = await readFile(dest, 'utf8');
  assertNoForbiddenKeysInText(text, 'export.jsonl');
  assert.ok(!text.includes(SECRET_COMMAND));
  assert.ok(!text.includes(SECRET_OUTPUT));
});

test('privacy: after deleteAll, no store file remains that could hold a record — including the index', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent());
  await store.appendFinding(makeFinding());
  await store.saveConfig(createDefaultConfig());
  // A stray temp file must not survive deletion either.
  await appendFile(join(dir, '.config.json.tmp-999-abcdef'), '{"x":1}', 'utf8');

  await store.deleteAll();
  const remaining = await readdir(dir);
  assert.deepEqual(remaining, ['config.json']);
  assert.ok(!remaining.includes('events.jsonl'));
  assert.ok(!remaining.includes('findings.jsonl'));
  assert.ok(!remaining.includes('index.json'));
  assert.ok(!remaining.some((name) => name.includes('.tmp-')));
  // The index file itself is gone — re-reading rebuilds an empty one.
  const index = await store.getIndex();
  assert.equal(index.events, 0);
  assert.equal(index.findings, 0);
  // And the rebuilt (empty) index also scans clean.
  const indexText = await readFile(indexPath(dir), 'utf8');
  assertNoForbiddenKeysInText(indexText, 'index.json');
});

test('privacy: prune preserves the privacy invariant — surviving lines on disk scan clean', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_old', timestamp: '2026-09-01T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_new', timestamp: '2026-11-29T00:00:00.000Z' }));
  await pruneStore(dir, { ...createDefaultConfig(), retention_days: 30 }, new Date('2026-11-30T00:00:00.000Z'));
  const text = await readFile(eventsPath(dir), 'utf8');
  assertNoForbiddenKeysInText(text, 'events.jsonl (after prune)');
  assert.ok(!text.includes('evt_old'));
  assert.ok(text.includes('evt_new'));
});
````
--- END FILE: tests/unit/privacy.test.ts ---

### 26. `tests/unit/repo-root.test.ts`

- SHA-256：`dbbb9375c3a1cab036ecc06957eee578bdb2f7f1bd6da72d372d952f889c93af`
- 字节：15558

--- START FILE: tests/unit/repo-root.test.ts (SHA-256: dbbb9375c3a1cab036ecc06957eee578bdb2f7f1bd6da72d372d952f889c93af) ---
````typescript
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
    return execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
    }).trim();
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
````
--- END FILE: tests/unit/repo-root.test.ts ---

### 27. `tests/unit/schema.test.ts`

- SHA-256：`6733e6f4d1fcb9a598eef45acde8e7859c43f1180bbf5f6cde7f2501e6799457`
- 字节：14987

--- START FILE: tests/unit/schema.test.ts (SHA-256: 6733e6f4d1fcb9a598eef45acde8e7859c43f1180bbf5f6cde7f2501e6799457) ---
````typescript
/**
 * P035-T002 schema contract tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps,
 * chosen per T001: node:test is available with no install). Run with
 * `npm test` — Node 24 type-strips this .ts file directly; `npm run
 * typecheck` (tsc) additionally proves the compile-time rejections below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG_SCHEMA,
  EVENT_SCHEMA,
  FINDING_SCHEMA,
  FORBIDDEN_PERSISTED_FIELDS,
  PATH_TRANSITIONS,
  RELIABLE_SESSION_QUALITIES,
  RULES,
  findForbiddenPersistedFields,
  isReliableSessionQuality,
} from '../../src/core/types.ts';
import type {
  Adapter,
  CommandFamily,
  CommandKind,
  CwdStatus,
  PathTransition,
  ProbeLoopEvidence,
  RepoRootStatus,
  RunScopeEvent,
  RunScopeFinding,
  SessionQuality,
} from '../../src/core/types.ts';
import {
  DEFAULT_CONFIG,
  createDefaultConfig,
  isValidConfig,
} from '../../src/store/config.ts';

/** Minimal valid event: Codex hook, PID unobserved (the common case). */
const codexEvent: RunScopeEvent = {
  schema: EVENT_SCHEMA,
  event_id: 'evt_01J0000000000000000000001',
  timestamp: '2026-11-29T10:03:24.000Z',
  adapter: 'codex',
  workspace_id: 'workspace_01',
  session_id: 'session_9f2abc',
  session_quality: 'exact',
  tool_call_id: 'tool_004',
  execution_id: 'exec_01J0000000000000000000001',
  os_pid: null, // Codex hooks do not expose the shell PID: must be null.
  cwd: '/work/monorepo',
  cwd_key: '/work/monorepo',
  cwd_status: 'resolved',
  repo_root: '/work/monorepo',
  repo_root_status: 'found',
  command_kind: 'PATH_PROBE',
  command_family: 'pwd',
  exit_code: 0,
  duration_ms: 4,
  sequence: 6,
};

/** Minimal valid finding for the probe-loop rule. */
const probeLoopFinding: RunScopeFinding = {
  schema: FINDING_SCHEMA,
  finding_id: 'finding_01',
  rule_id: 'PATH_PROBE_LOOP',
  severity: 'warning',
  session_id: 'session_9f2abc',
  event_ids: ['evt_004', 'evt_005', 'evt_006'],
  cwd: '/work/monorepo',
  evidence: { probe_count: 3, window_seconds: 4, same_cwd: true },
  confidence: 'deterministic_rule',
  message: '同一可靠 session 在同一目录连续执行了 3 次路径探测。',
};

test('event: every required field is present and execution_id is mandatory', () => {
  const requiredKeys = [
    'schema', 'event_id', 'timestamp', 'adapter', 'workspace_id',
    'session_id', 'session_quality', 'tool_call_id', 'execution_id',
    'os_pid', 'cwd', 'cwd_key', 'cwd_status', 'repo_root',
    'repo_root_status', 'command_kind', 'command_family', 'exit_code',
    'duration_ms', 'sequence',
  ] as const;
  for (const key of requiredKeys) {
    assert.ok(key in codexEvent, `missing field ${key}`);
  }
  assert.equal(codexEvent.schema, 'runscope.event/v1');
  assert.notEqual(codexEvent.execution_id, '');
  assert.equal(typeof codexEvent.sequence, 'number');
  assert.ok(Number.isInteger(codexEvent.sequence));
});

test('event: nullable fields accept null (workspace/session/tool-call/cwd/repo/pid/exit/duration)', () => {
  // Workspace-only event: no session, no tool call id, no PID, no repo.
  const degraded: RunScopeEvent = {
    ...codexEvent,
    adapter: 'exec',
    workspace_id: null,
    session_id: null,
    session_quality: 'unknown',
    tool_call_id: null,
    os_pid: null,
    cwd: null,
    cwd_key: null,
    cwd_status: 'missing',
    repo_root: null,
    repo_root_status: 'not_git',
    command_kind: 'UNKNOWN',
    command_family: 'unknown',
    exit_code: null,
    duration_ms: null,
  };
  assert.equal(degraded.session_id, null);
  assert.equal(degraded.tool_call_id, null);
  assert.equal(degraded.os_pid, null);
  assert.equal(degraded.cwd, null);
  assert.equal(degraded.repo_root, null);
  assert.equal(degraded.exit_code, null);
  assert.equal(degraded.duration_ms, null);
  // ...but execution_id stays mandatory even when everything else degrades.
  assert.notEqual(degraded.execution_id, '');
});

test('session quality: exactly the four values exact/inferred/workspace/unknown', () => {
  const all: SessionQuality[] = ['exact', 'inferred', 'workspace', 'unknown'];
  assert.equal(all.length, 4);
  assert.deepEqual([...all].sort(), ['exact', 'inferred', 'unknown', 'workspace']);
  assert.equal(isReliableSessionQuality('exact'), true);
  assert.equal(isReliableSessionQuality('inferred'), true);
  assert.equal(isReliableSessionQuality('workspace'), false);
  assert.equal(isReliableSessionQuality('unknown'), false);
  assert.deepEqual([...RELIABLE_SESSION_QUALITIES], ['exact', 'inferred']);
});

test('PID semantics: os_pid is null unless a real child PID was observed', () => {
  // Codex hook events never carry a PID.
  assert.equal(codexEvent.os_pid, null);
  // Only the exec wrapper may fill it, with a real observed number.
  const execEvent: RunScopeEvent = {
    ...codexEvent,
    adapter: 'exec',
    session_id: null,
    session_quality: 'workspace',
    tool_call_id: null,
    os_pid: 42421,
  };
  assert.equal(typeof execEvent.os_pid, 'number');
  assert.ok(Number.isInteger(execEvent.os_pid));
  assert.ok((execEvent.os_pid as number) > 0);
});

test('enums: adapter / cwd_status / repo_root_status / command_kind / command_family', () => {
  const adapters: Adapter[] = ['codex', 'exec'];
  assert.equal(adapters.length, 2);
  const cwdStatuses: CwdStatus[] = ['resolved', 'missing', 'denied', 'invalid'];
  assert.equal(cwdStatuses.length, 4);
  const repoStatuses: RepoRootStatus[] = ['found', 'not_git', 'unavailable', 'timed_out'];
  assert.equal(repoStatuses.length, 4);
  const kinds: CommandKind[] = ['PATH_PROBE', 'CD_INTENT', 'OTHER', 'UNKNOWN'];
  assert.equal(kinds.length, 4);
  const families: CommandFamily[] = [
    'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
    'cd', 'Set-Location', 'Push-Location', 'other', 'unknown',
  ];
  assert.equal(families.length, 11);
  // The event example uses only allowlisted values.
  assert.ok(kinds.includes(codexEvent.command_kind));
  assert.ok(families.includes(codexEvent.command_family));
});

test('finding: PATH_PROBE_LOOP shape, severity, evidence and minimal event ids', () => {
  assert.equal(probeLoopFinding.schema, 'runscope.finding/v1');
  assert.equal(probeLoopFinding.rule_id, 'PATH_PROBE_LOOP');
  assert.equal(probeLoopFinding.severity, 'warning');
  assert.equal(probeLoopFinding.confidence, 'deterministic_rule');
  assert.equal(probeLoopFinding.event_ids.length, 3);
  assert.deepEqual(probeLoopFinding.event_ids, ['evt_004', 'evt_005', 'evt_006']);
  const ev = probeLoopFinding.evidence as ProbeLoopEvidence;
  assert.equal(ev.probe_count, 3);
  assert.equal(ev.window_seconds, 4);
  assert.equal(ev.same_cwd, true);
});

test('PATH_TRANSITION: exactly the seven frozen values, in spec order', () => {
  const expected: PathTransition[] = [
    'SAME_DIR', 'DESCENDANT', 'ANCESTOR', 'SIBLING',
    'REPO_SWITCH', 'ANCHOR_RETURN', 'UNRESOLVED',
  ];
  assert.deepEqual([...PATH_TRANSITIONS], expected);
  assert.equal(new Set(PATH_TRANSITIONS).size, 7);
});

test('rule constants: frozen in one place with the spec values', () => {
  assert.equal(RULES.PATH_PROBE_LOOP.min_consecutive_probes, 3);
  assert.equal(RULES.PATH_PROBE_LOOP.max_window_seconds, 90);
  assert.equal(RULES.PATH_PROBE_LOOP.same_cwd_key, true);
  assert.equal(RULES.PATH_PROBE_LOOP.reliable_session_required, true);
  assert.equal(RULES.CD_NOT_PERSISTED.recognized_syntax_only, true);
  assert.equal(RULES.CD_NOT_PERSISTED.next_call_same_base_cwd, true);
  assert.equal(RULES.CD_NOT_PERSISTED.reliable_session_required, true);
  // Frozen: the object is deeply readonly at the type level (`as const`).
  assert.equal(Object.isFrozen(RULES.PATH_PROBE_LOOP), false); // runtime freeze is T004/T006 scope; type-level freeze is what T002 guarantees
});

test('privacy: forbidden persisted fields are exactly the six spec fields', () => {
  assert.deepEqual(
    [...FORBIDDEN_PERSISTED_FIELDS].sort(),
    ['command_text', 'env', 'prompt', 'stderr', 'stdout', 'transcript'],
  );
});

test('privacy: no forbidden field appears in a persisted event or finding', () => {
  for (const record of [codexEvent, probeLoopFinding]) {
    assert.deepEqual(
      findForbiddenPersistedFields(record as unknown as Record<string, unknown>),
      [],
    );
  }
  // Serialized JSONL must not contain the forbidden keys either.
  const jsonl = JSON.stringify(codexEvent) + '\n' + JSON.stringify(probeLoopFinding);
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.ok(!jsonl.includes(`"${field}"`), `serialized record leaks ${field}`);
  }
});

test('privacy: findForbiddenPersistedFields flags every forbidden key present', () => {
  const dirty = {
    ...codexEvent,
    command_text: 'pwd',
    stdout: '...',
    env: { HOME: '/home/x' },
  };
  assert.deepEqual(
    findForbiddenPersistedFields(dirty as unknown as Record<string, unknown>),
    ['command_text', 'stdout', 'env'],
  );
  const allDirty: Record<string, unknown> = {};
  for (const field of FORBIDDEN_PERSISTED_FIELDS) allDirty[field] = 'x';
  assert.deepEqual(
    findForbiddenPersistedFields(allDirty).sort(),
    [...FORBIDDEN_PERSISTED_FIELDS].sort(),
  );
});

test('privacy: adapter inputs may carry command/env transiently, but the event built from them must not', () => {
  // A Codex hook input legitimately contains tool_input (raw command +
  // env); the event type has no command/env field precisely because
  // upstream values must be classified in memory and dropped.
  const upstream = {
    hook_event_name: 'PreToolUse',
    session_id: 'session_9f2abc',
    tool_use_id: 'tool_004',
    tool_name: 'Bash',
    cwd: '/work/monorepo',
    tool_input: { command: 'ls -la', env: { SECRET_X: 'must-not-persist' } },
  } as const;
  assert.ok('tool_input' in upstream);
  assert.ok(!('command_text' in upstream));
  // The persisted event derived from it carries neither key.
  assert.ok(!('command_text' in codexEvent));
  assert.ok(!('env' in codexEvent));
});

test('config: defaults match PROJECT_BOOK §7.3 and freeze privacy off', () => {
  assert.equal(DEFAULT_CONFIG.schema, 'runscope.config/v1');
  assert.equal(DEFAULT_CONFIG.schema, CONFIG_SCHEMA);
  assert.equal(DEFAULT_CONFIG.storage, 'platform-default');
  assert.equal(DEFAULT_CONFIG.retention_days, 30);
  assert.equal(DEFAULT_CONFIG.capture.store_command_text, false);
  assert.equal(DEFAULT_CONFIG.capture.store_output, false);
  assert.equal(DEFAULT_CONFIG.capture.store_environment, false);
  assert.equal(
    DEFAULT_CONFIG.analysis.probe_loop_min_count,
    RULES.PATH_PROBE_LOOP.min_consecutive_probes,
  );
  assert.equal(
    DEFAULT_CONFIG.analysis.probe_loop_max_gap_seconds,
    RULES.PATH_PROBE_LOOP.max_window_seconds,
  );
  assert.equal(DEFAULT_CONFIG.analysis.probe_loop_consecutive_only, true);
  assert.deepEqual(DEFAULT_CONFIG.workspace_roots, []);
  assert.equal(isValidConfig(DEFAULT_CONFIG), true);
});

test('config: createDefaultConfig returns an independent copy', () => {
  const a = createDefaultConfig();
  const b = createDefaultConfig();
  a.retention_days = 7;
  a.workspace_roots.push('/tmp/x');
  a.analysis.probe_loop_min_count = 5;
  assert.equal(b.retention_days, 30);
  assert.deepEqual(b.workspace_roots, []);
  assert.equal(b.analysis.probe_loop_min_count, 3);
  assert.equal(DEFAULT_CONFIG.retention_days, 30);
  assert.deepEqual(DEFAULT_CONFIG.workspace_roots, []);
});

test('config: isValidConfig rejects privacy-on, wrong schema and bad values', () => {
  const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as Record<string, unknown>;
  const withMutations = (mutate: (c: Record<string, unknown>) => void): unknown => {
    const copy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    mutate(copy);
    return copy;
  };
  assert.equal(isValidConfig(null), false);
  assert.equal(isValidConfig('runscope'), false);
  assert.equal(isValidConfig([]), false);
  assert.equal(isValidConfig(withMutations((c) => { c['schema'] = 'runscope.config/v2'; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['storage'] = 'cloud'; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['retention_days'] = -1; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['retention_days'] = 1.5; })), false);
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_command_text'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_output'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_environment'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_min_count'] = 1;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_max_gap_seconds'] = 0;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => { c['workspace_roots'] = ['/ok', 42]; })),
    false,
  );
  // Tightening the probe threshold is allowed; defaults stay the frozen values.
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_min_count'] = 5;
    })),
    true,
  );
});

// --- Compile-time rejections (proved by `npm run typecheck`, not at runtime).
// If any of these lines compiled without error, tsc would fail the build.

// @ts-expect-error command_text must never appear on a persisted event
const _badCommandText: RunScopeEvent = { ...codexEvent, command_text: 'pwd' };
// @ts-expect-error stdout must never appear on a persisted event
const _badStdout: RunScopeEvent = { ...codexEvent, stdout: 'x' };
// @ts-expect-error env must never appear on a persisted event
const _badEnv: RunScopeEvent = { ...codexEvent, env: {} };
// @ts-expect-error prompt must never appear on a persisted finding
const _badPrompt: RunScopeFinding = { ...probeLoopFinding, prompt: 'x' };
// @ts-expect-error os_pid must be an observed number or null, never a string label
const _badPid: RunScopeEvent = { ...codexEvent, os_pid: 'host-pid' };
const _badNoExecutionId: RunScopeEvent = {
  ...codexEvent,
  // @ts-expect-error execution_id is required and cannot be dropped
  execution_id: undefined,
};
// @ts-expect-error session_quality accepts only the four frozen values
const _badQuality: RunScopeEvent = { ...codexEvent, session_quality: 'guessed' };
const _badCapture = {
  ...DEFAULT_CONFIG,
  // @ts-expect-error capture switches are frozen to literal false at the type level
  capture: { store_command_text: true, store_output: false, store_environment: false },
} satisfies typeof DEFAULT_CONFIG;

void [_badCommandText, _badStdout, _badEnv, _badPrompt, _badPid, _badNoExecutionId, _badQuality, _badCapture];
````
--- END FILE: tests/unit/schema.test.ts ---

### 28. `tests/unit/store.test.ts`

- SHA-256：`a51fc9d27be71a7a1291ce94ff7af4b19b9f7349146418b773448928808943c6`
- 字节：39347

--- START FILE: tests/unit/store.test.ts (SHA-256: a51fc9d27be71a7a1291ce94ff7af4b19b9f7349146418b773448928808943c6) ---
````typescript
/**
 * P035-T004 store tests: append-only JSONL, atomic config, retention,
 * delete / export.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run: `node --test tests/unit/store.test.ts tests/unit/privacy.test.ts`
 * or `npm test` (now covers all three unit suites). Every test uses a
 * fresh `fs.mkdtemp` directory in the system temp area and removes it
 * afterwards — no test ever writes into the repo working tree.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFile, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_SCHEMA, FINDING_SCHEMA } from '../../src/core/types.ts';
import type { RunScopeEvent, RunScopeFinding } from '../../src/core/types.ts';
import { createDefaultConfig } from '../../src/store/config.ts';
import {
  JsonlStore,
  configPath,
  eventsPath,
  findingsPath,
  indexPath,
  isValidStoreIndex,
  loadConfigFile,
  readIndexCacheFile,
  rebuildIndex,
  resolveStoreDir,
  saveConfigFile,
} from '../../src/store/jsonl.ts';
import type { StoreIndex } from '../../src/store/jsonl.ts';
import { countExpiredEvents, isExpired, pruneEventsFile, pruneStore } from '../../src/store/retention.ts';

async function tempDir(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'runscope-t004-store-'));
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
    duration_ms: 4,
    sequence: 999, // caller-supplied sequence MUST be ignored by the store
    ...overrides,
  };
}

function makeFinding(overrides: Partial<RunScopeFinding> = {}): RunScopeFinding {
  return {
    schema: FINDING_SCHEMA,
    finding_id: 'finding_01',
    rule_id: 'PATH_PROBE_LOOP',
    severity: 'warning',
    session_id: 'session_9f2abc',
    event_ids: ['evt_004', 'evt_005', 'evt_006'],
    cwd: '/work/monorepo',
    evidence: { probe_count: 3, window_seconds: 4, same_cwd: true },
    confidence: 'deterministic_rule',
    message: '同一可靠 session 在同一目录连续执行了 3 次路径探测。',
    ...overrides,
  };
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function lineCount(path: string): Promise<number> {
  const text = await readFile(path, 'utf8');
  return text.split('\n').filter((line) => line.length > 0).length;
}

// ---------------------------------------------------------------------------
// Store directory resolution (PROJECT_BOOK §10)
// ---------------------------------------------------------------------------

test('resolveStoreDir: Linux prefers $XDG_STATE_HOME, else ~/.local/state/runscope', () => {
  assert.equal(
    resolveStoreDir({ platform: 'linux', env: { XDG_STATE_HOME: '/xdg/state' }, homeDir: '/home/u' }),
    '/xdg/state/runscope',
  );
  assert.equal(
    resolveStoreDir({ platform: 'linux', env: {}, homeDir: '/home/u' }),
    '/home/u/.local/state/runscope',
  );
  // Empty XDG_STATE_HOME counts as unset.
  assert.equal(
    resolveStoreDir({ platform: 'linux', env: { XDG_STATE_HOME: '' }, homeDir: '/home/u' }),
    '/home/u/.local/state/runscope',
  );
});

test('resolveStoreDir: Windows uses %LOCALAPPDATA%\\RunScope', () => {
  assert.equal(
    resolveStoreDir({ platform: 'win32', env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, homeDir: 'C:\\Users\\u' }),
    'C:\\Users\\u\\AppData\\Local\\RunScope',
  );
  assert.equal(
    resolveStoreDir({ platform: 'win32', env: {}, homeDir: 'C:\\Users\\u' }),
    'C:\\Users\\u\\AppData\\Local\\RunScope',
  );
});

// ---------------------------------------------------------------------------
// Append-only JSONL + monotonic sequence
// ---------------------------------------------------------------------------

test('append/read roundtrip: one JSON object per line, sequence assigned 1..n', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const first = await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  const second = await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  assert.equal(first.sequence, 1);
  assert.equal(second.sequence, 2);
  // Caller-supplied sequence (999) was ignored, not persisted.
  assert.notEqual(first.sequence, 999);

  const text = await readFile(eventsPath(dir), 'utf8');
  const lines = text.split('\n').filter((line) => line.length > 0);
  assert.equal(lines.length, 2);
  for (const line of lines) {
    assert.doesNotThrow(() => JSON.parse(line) as unknown);
  }
  const { records, skipped, totalLines } = await store.readEvents();
  assert.equal(records.length, 2);
  assert.equal(skipped, 0);
  assert.equal(totalLines, 2);
  assert.deepEqual(records.map((event) => event.sequence), [1, 2]);
  assert.deepEqual(records.map((event) => event.event_id), ['evt_01', 'evt_02']);
});

test('concurrent append: 50 parallel appends keep un-interleaved lines and unique monotonic sequences', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const stored = await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      store.appendEvent(makeEvent({ event_id: `evt_${String(i).padStart(2, '0')}` })),
    ),
  );
  assert.equal(await lineCount(eventsPath(dir)), 50);
  const sequences = stored.map((event) => event.sequence).sort((a, b) => a - b);
  assert.deepEqual(sequences, Array.from({ length: 50 }, (_, i) => i + 1));
  const { records } = await store.readEvents();
  assert.equal(records.length, 50);
  const onDisk = records.map((event) => event.sequence);
  assert.deepEqual(onDisk, [...onDisk].sort((a, b) => a - b));
  assert.equal(new Set(onDisk).size, 50);
  // Every line parses as exactly one JSON object.
  const text = await readFile(eventsPath(dir), 'utf8');
  for (const line of text.split('\n').filter((l) => l.length > 0)) {
    assert.equal(typeof JSON.parse(line), 'object');
  }
});

test('corrupt line recovery: bad JSON and wrong-schema lines are skipped and counted, store stays usable', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  await appendFile(eventsPath(dir), 'this is not json\n', 'utf8');
  await appendFile(eventsPath(dir), '{"schema":"runscope.event/v2","event_id":"evt_x"}\n', 'utf8');
  await appendFile(eventsPath(dir), '[1,2,3]\n', 'utf8');

  const { records, skipped, totalLines } = await store.readEvents();
  assert.equal(records.length, 2);
  assert.equal(skipped, 3);
  assert.equal(totalLines, 5);
  assert.deepEqual(records.map((event) => event.event_id), ['evt_01', 'evt_02']);

  // The store is still appendable afterwards; sequence continues from max.
  const third = await store.appendEvent(makeEvent({ event_id: 'evt_03' }));
  assert.equal(third.sequence, 3);
  const after = await store.readEvents();
  assert.equal(after.records.length, 3);
  assert.equal(after.skipped, 3);
});

test('findings append/read: findings.jsonl is a separate append-only file', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendFinding(makeFinding({ finding_id: 'finding_01' }));
  await store.appendFinding(makeFinding({ finding_id: 'finding_02' }));
  const { records, skipped, totalLines } = await store.readFindings();
  assert.equal(records.length, 2);
  assert.equal(skipped, 0);
  assert.equal(totalLines, 2);
  assert.deepEqual(records.map((f) => f.finding_id), ['finding_01', 'finding_02']);
  assert.equal(await fileExists(eventsPath(dir)), false);
});

test('index: counts and lastSequence track appends; a corrupt index is rebuilt from a scan', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  await store.appendFinding(makeFinding());
  const index = await store.getIndex();
  assert.equal(index.events, 2);
  assert.equal(index.findings, 1);
  assert.equal(index.lastSequence, 2);
  assert.equal(index.version, 1);

  // Corrupt the cache: the next read rebuilds it from the files.
  await writeFile(indexPath(dir), '{not json', 'utf8');
  const rebuilt = await store.getIndex();
  assert.equal(rebuilt.events, 2);
  assert.equal(rebuilt.findings, 1);
  assert.equal(rebuilt.lastSequence, 2);
});

// ---------------------------------------------------------------------------
// Atomic config write + validated load with fallback reporting
// ---------------------------------------------------------------------------

test('config: save/load roundtrip via the store; no temp files remain', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const custom = { ...createDefaultConfig(), retention_days: 7 };
  await store.saveConfig(custom);
  const loaded = await store.loadConfig();
  assert.equal(loaded.source, 'file');
  assert.equal(loaded.reason, null);
  assert.equal(loaded.config.retention_days, 7);
  const entries = await readdir(dir);
  assert.deepEqual(entries.filter((name) => name.includes('.tmp-')), []);
  // The written file is pretty-printed JSON that parses back cleanly.
  const parsed = JSON.parse(await readFile(configPath(dir), 'utf8')) as unknown;
  assert.deepEqual(parsed, custom);
});

test('config: privacy-on config is rejected on save and the file is untouched', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.saveConfig(createDefaultConfig());
  const before = await readFile(configPath(dir), 'utf8');
  const privacyOn = JSON.parse(JSON.stringify(createDefaultConfig())) as Record<string, unknown>;
  (privacyOn['capture'] as Record<string, unknown>)['store_command_text'] = true;
  await assert.rejects(
    saveConfigFile(dir, privacyOn as never),
    /refusing to save invalid config/,
  );
  assert.equal(await readFile(configPath(dir), 'utf8'), before);
});

test('config: missing file falls back to defaults and reports the reason', async (t) => {
  const dir = await tempDir(t);
  const loaded = await loadConfigFile(dir);
  assert.equal(loaded.source, 'default-missing');
  assert.match(loaded.reason ?? '', /not found/);
  assert.deepEqual(loaded.config, createDefaultConfig());
});

test('config: corrupt JSON falls back to defaults and reports corrupt (not missing)', async (t) => {
  const dir = await tempDir(t);
  await writeFile(configPath(dir), '{bad json', 'utf8');
  const loaded = await loadConfigFile(dir);
  assert.equal(loaded.source, 'default-corrupt');
  assert.match(loaded.reason ?? '', /not valid JSON/);
  assert.deepEqual(loaded.config, createDefaultConfig());
});

test('config: well-formed but invalid config (privacy switch true) falls back and reports invalid', async (t) => {
  const dir = await tempDir(t);
  const bad = JSON.parse(JSON.stringify(createDefaultConfig())) as Record<string, unknown>;
  (bad['capture'] as Record<string, unknown>)['store_output'] = true;
  await writeFile(configPath(dir), JSON.stringify(bad), 'utf8');
  const loaded = await loadConfigFile(dir);
  assert.equal(loaded.source, 'default-invalid');
  assert.match(loaded.reason ?? '', /isValidConfig/);
  assert.deepEqual(loaded.config, createDefaultConfig());
});

// ---------------------------------------------------------------------------
// Retention / pruning
// ---------------------------------------------------------------------------

test('isExpired: pure check — retention 0 never expires, unparseable dates never expire, cutoff is exclusive', () => {
  const now = new Date('2026-11-30T00:00:00.000Z');
  assert.equal(isExpired('2026-01-01T00:00:00.000Z', 0, now), false);
  assert.equal(isExpired('2026-01-01T00:00:00.000Z', 30, now), true);
  assert.equal(isExpired('2026-11-29T00:00:00.000Z', 30, now), false);
  // Exactly at the cutoff (30 days before now) is kept.
  assert.equal(isExpired('2026-10-31T00:00:00.000Z', 30, now), false);
  assert.equal(isExpired('not-a-date', 30, now), false);
});

test('prune: expired events are deleted, fresh and boundary events kept, corrupt lines preserved verbatim', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const now = new Date('2026-11-30T00:00:00.000Z');
  await store.appendEvent(makeEvent({ event_id: 'evt_old', timestamp: '2026-09-01T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_new', timestamp: '2026-11-29T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_edge', timestamp: '2026-10-31T00:00:00.000Z' }));
  await appendFile(eventsPath(dir), 'garbage-line\n', 'utf8');
  const beforeText = await readFile(eventsPath(dir), 'utf8');

  const result = await pruneStore(dir, { ...createDefaultConfig(), retention_days: 30 }, now);
  assert.equal(result.retentionDays, 30);
  assert.equal(result.deleted, 1);
  assert.equal(result.kept, 2);
  assert.equal(result.keptCorrupt, 1);
  assert.equal(result.totalLines, 4);
  assert.equal(result.rewritten, true);

  const { records } = await store.readEvents();
  assert.deepEqual(records.map((event) => event.event_id), ['evt_new', 'evt_edge']);
  // The corrupt line survived byte-identical; survivors were not re-serialized.
  const afterText = await readFile(eventsPath(dir), 'utf8');
  assert.ok(afterText.includes('garbage-line'));
  for (const line of afterText.split('\n').filter((l) => l.length > 0 && l !== 'garbage-line')) {
    assert.ok(beforeText.includes(line));
  }
  // No temp files left behind by the atomic rewrite.
  assert.deepEqual((await readdir(dir)).filter((name) => name.includes('.tmp-')), []);
});

test('prune: retention_days=0 deletes nothing and does not rewrite the file', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_old', timestamp: '2020-01-01T00:00:00.000Z' }));
  const before = await readFile(eventsPath(dir), 'utf8');
  const result = await pruneStore(dir, { ...createDefaultConfig(), retention_days: 0 });
  assert.equal(result.deleted, 0);
  assert.equal(result.kept, 1);
  assert.equal(result.rewritten, false);
  assert.equal(await readFile(eventsPath(dir), 'utf8'), before);
});

test('prune: nothing expired means no rewrite; missing file is a no-op', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ timestamp: '2026-11-29T00:00:00.000Z' }));
  const before = await readFile(eventsPath(dir), 'utf8');
  const result = await pruneEventsFile(eventsPath(dir), 30, new Date('2026-11-30T00:00:00.000Z'));
  assert.equal(result.deleted, 0);
  assert.equal(result.rewritten, false);
  assert.equal(await readFile(eventsPath(dir), 'utf8'), before);

  const missing = await pruneEventsFile(join(dir, 'no-such.jsonl'), 30);
  assert.deepEqual(missing, {
    deleted: 0, kept: 0, keptCorrupt: 0, keptUnparseable: 0, totalLines: 0, rewritten: false,
  });
});

test('countExpiredEvents: counts without deleting', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ timestamp: '2026-09-01T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ timestamp: '2026-11-29T00:00:00.000Z' }));
  const counted = await countExpiredEvents(dir, 30, new Date('2026-11-30T00:00:00.000Z'));
  assert.equal(counted.expired, 1);
  assert.equal(counted.total, 2);
  assert.equal((await store.readEvents()).records.length, 2);
});

// ---------------------------------------------------------------------------
// Delete-all + redacted export
// ---------------------------------------------------------------------------

test('deleteAll: removes events, findings and index, keeps config, restarts sequence at 1', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent());
  await store.appendFinding(makeFinding());
  await store.saveConfig({ ...createDefaultConfig(), retention_days: 7 });
  assert.equal(await fileExists(indexPath(dir)), true);

  const result = await store.deleteAll();
  assert.equal(result.configDeleted, false);
  assert.equal(await fileExists(eventsPath(dir)), false);
  assert.equal(await fileExists(findingsPath(dir)), false);
  assert.equal(await fileExists(indexPath(dir)), false);
  assert.equal(await fileExists(configPath(dir)), true);
  assert.equal((await store.loadConfig()).config.retention_days, 7);

  const restarted = await store.appendEvent(makeEvent({ event_id: 'evt_after_delete' }));
  assert.equal(restarted.sequence, 1);
});

test('deleteAll with includeConfig: also removes config.json', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent());
  await store.saveConfig(createDefaultConfig());
  const result = await store.deleteAll({ includeConfig: true });
  assert.equal(result.configDeleted, true);
  assert.equal(await fileExists(configPath(dir)), false);
  assert.equal(await fileExists(eventsPath(dir)), false);
});

test('exportRedacted: writes events + findings, counts match, no temp files remain', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  await store.appendFinding(makeFinding());
  const dest = join(dir, 'export.jsonl');
  const result = await store.exportRedacted(dest);
  assert.equal(result.eventsExported, 2);
  assert.equal(result.findingsExported, 1);
  assert.equal(result.skippedForbidden, 0);
  assert.equal(await lineCount(dest), 3);
  const exported = (await readFile(dest, 'utf8')).split('\n').filter((l) => l.length > 0);
  for (const line of exported) assert.doesNotThrow(() => JSON.parse(line) as unknown);
  assert.deepEqual((await readdir(dir)).filter((name) => name.includes('.tmp-')), []);
});

test('exportRedacted: redactPaths replaces the home prefix with ~', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({
    cwd: '/home/testuser/work/monorepo',
    cwd_key: '/home/testuser/work/monorepo',
    repo_root: '/home/testuser/work/monorepo',
  }));
  const dest = join(dir, 'export.jsonl');
  await store.exportRedacted(dest, { redactPaths: true, homeDir: '/home/testuser' });
  const text = await readFile(dest, 'utf8');
  assert.ok(!text.includes('/home/testuser'));
  assert.ok(text.includes('~/work/monorepo'));
});

test('exportRedacted: a hand-edited finding with a nested forbidden key is skipped, not exported', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendFinding(makeFinding({ finding_id: 'finding_ok' }));
  // Bypass the append gate by hand-editing the file (simulates tampering).
  const dirty = {
    ...makeFinding({ finding_id: 'finding_dirty' }),
    evidence: { probe_count: 3, window_seconds: 4, same_cwd: true, prompt: 'leaked' },
  };
  await appendFile(findingsPath(dir), `${JSON.stringify(dirty)}\n`, 'utf8');
  const dest = join(dir, 'export.jsonl');
  const result = await store.exportRedacted(dest);
  assert.equal(result.findingsExported, 1);
  assert.equal(result.skippedForbidden, 1);
  const text = await readFile(dest, 'utf8');
  assert.ok(!text.includes('finding_dirty'));
  assert.ok(!text.includes('"prompt"'));
});

// ---------------------------------------------------------------------------
// T012-FIX-01: incremental index updates (no full rebuildIndex per append)
// ---------------------------------------------------------------------------

/** Compare index fields ignoring `updatedAt` (a wall-clock timestamp). */
function indexFields(index: StoreIndex): { version: 1; events: number; findings: number; lastSequence: number } {
  return {
    version: index.version,
    events: index.events,
    findings: index.findings,
    lastSequence: index.lastSequence,
  };
}

async function readIndexFile(dir: string): Promise<StoreIndex> {
  return JSON.parse(await readFile(indexPath(dir), 'utf8')) as StoreIndex;
}

test('index (FIX-01): incremental index equals a full rebuild after N appends; reads round-trip', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  for (let i = 0; i < 25; i += 1) {
    await store.appendEvent(makeEvent({ event_id: `evt_${String(i + 1).padStart(2, '0')}` }));
    if (i % 4 === 0) await store.appendFinding(makeFinding({ finding_id: `finding_${i}` }));
  }
  // 25 events (i = 0, 4, 8, 12, 16, 20, 24 -> 7 findings).
  const onDisk = await readIndexFile(dir);
  assert.deepEqual(indexFields(onDisk), { version: 1, events: 25, findings: 7, lastSequence: 25 });
  // The incremental index must match a freshly computed full rebuild,
  // field by field (updatedAt excluded: it is a wall-clock timestamp).
  const rebuilt = await rebuildIndex(dir);
  assert.deepEqual(indexFields(onDisk), indexFields(rebuilt));
  // Read-back is consistent with the same appends.
  const events = await store.readEvents();
  assert.equal(events.records.length, 25);
  assert.equal(events.skipped, 0);
  assert.deepEqual(events.records.map((event) => event.sequence), Array.from({ length: 25 }, (_, i) => i + 1));
  const findings = await store.readFindings();
  assert.equal(findings.records.length, 7);
  assert.equal(findings.skipped, 0);
  // No temp files left behind by the incremental atomic index writes.
  assert.deepEqual((await readdir(dir)).filter((name) => name.includes('.tmp-')), []);
});

test('index (FIX-01): fresh instance without init() on a pre-seeded store keeps true counts', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  for (let i = 0; i < 10; i += 1) await seeder.appendEvent(makeEvent({ event_id: `evt_${i}` }));
  for (let i = 0; i < 3; i += 1) await seeder.appendFinding(makeFinding({ finding_id: `finding_${i}` }));

  const store = new JsonlStore(dir); // no init(): first append seeds the cache
  for (let i = 0; i < 5; i += 1) await store.appendEvent(makeEvent({ event_id: `evt_new_${i}` }));
  await store.appendFinding(makeFinding({ finding_id: 'finding_new_0' }));
  await store.appendFinding(makeFinding({ finding_id: 'finding_new_1' }));

  const onDisk = await readIndexFile(dir);
  assert.deepEqual(indexFields(onDisk), { version: 1, events: 15, findings: 5, lastSequence: 15 });
  assert.deepEqual(indexFields(onDisk), indexFields(await rebuildIndex(dir)));
  assert.equal((await store.readEvents()).records.length, 15);
  assert.equal((await store.readFindings()).records.length, 5);
  // Sequences continued from the seeded maximum, not restarted at 1.
  const sequences = (await store.readEvents()).records.map((event) => event.sequence);
  assert.deepEqual(sequences, Array.from({ length: 15 }, (_, i) => i + 1));
});

test('index (FIX-01): missing or corrupt on-disk index does not poison the incremental cache', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));

  // Corrupt the cache, then append via a FRESH instance (no init()).
  await writeFile(indexPath(dir), '{not json', 'utf8');
  const fresh = new JsonlStore(dir);
  await fresh.appendEvent(makeEvent({ event_id: 'evt_03' }));
  await fresh.appendFinding(makeFinding());
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 3, findings: 1, lastSequence: 3 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));

  // Same again with the index file deleted outright.
  await rm(indexPath(dir), { force: true });
  const fresh2 = new JsonlStore(dir);
  await fresh2.appendEvent(makeEvent({ event_id: 'evt_04' }));
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 4, findings: 1, lastSequence: 4 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
});

test('index (FIX-01): 50 concurrent appends keep the index exact', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      store.appendEvent(makeEvent({ event_id: `evt_${String(i).padStart(2, '0')}` })),
    ),
  );
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 50, findings: 0, lastSequence: 50 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
  assert.equal((await store.readEvents()).records.length, 50);
});

test('index (FIX-01): index stays exact after deleteAll + re-append', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_03' }));
  await store.appendFinding(makeFinding());
  await store.deleteAll();
  assert.equal(await fileExists(indexPath(dir)), false);

  const first = await store.appendEvent(makeEvent({ event_id: 'evt_after' }));
  assert.equal(first.sequence, 1);
  await store.appendEvent(makeEvent({ event_id: 'evt_after_2' }));
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 2, findings: 0, lastSequence: 2 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
});

test('index (FIX-01): hand-appended corrupt lines do not change the incremental counts', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_02' }));
  await appendFile(eventsPath(dir), 'this is not json\n', 'utf8');
  await appendFile(eventsPath(dir), '{"schema":"runscope.event/v2","event_id":"evt_x"}\n', 'utf8');

  const third = await store.appendEvent(makeEvent({ event_id: 'evt_03' }));
  assert.equal(third.sequence, 3);
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 3, findings: 0, lastSequence: 3 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
  const after = await store.readEvents();
  assert.equal(after.records.length, 3);
  assert.equal(after.skipped, 2);
});

test('index (FIX-01): findings-only appends advance only the findings count', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  await store.appendFinding(makeFinding({ finding_id: 'finding_01' }));
  await store.appendFinding(makeFinding({ finding_id: 'finding_02' }));
  await store.appendFinding(makeFinding({ finding_id: 'finding_03' }));
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 0, findings: 3, lastSequence: 0 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
  assert.deepEqual(indexFields(await store.getIndex()), { version: 1, events: 0, findings: 3, lastSequence: 0 });
});

test('index (FIX-01): init() seeds the incremental cache; later appends stay exact', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  for (let i = 0; i < 6; i += 1) await seeder.appendEvent(makeEvent({ event_id: `evt_${i}` }));

  const store = new JsonlStore(dir);
  const initIndex = await store.init();
  assert.deepEqual(indexFields(initIndex), { version: 1, events: 6, findings: 0, lastSequence: 6 });
  await store.appendEvent(makeEvent({ event_id: 'evt_06' }));
  await store.appendFinding(makeFinding());
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 7, findings: 1, lastSequence: 7 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));
});

// ---------------------------------------------------------------------------
// T012-FIX-01b: fresh-instance seed reads the on-disk index.json (O(1));
// a full rebuildIndex() scan is only the fallback for a missing /
// unparseable / invalid index. Prune rebuilds the index after rewriting.
// ---------------------------------------------------------------------------

test('index (FIX-01b): fresh instance seeds from a valid on-disk index without scanning the JSONL files', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  for (let i = 0; i < 3; i += 1) await seeder.appendEvent(makeEvent({ event_id: `evt_${i}` }));
  await seeder.appendFinding(makeFinding({ finding_id: 'finding_0' }));
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 3, findings: 1, lastSequence: 3 });

  // Proof of "no scan": move the events file away entirely. A seed that
  // scanned the JSONL files would see zero events and assign sequence 1;
  // a seed that adopts the on-disk index assigns 3 + 1 = 4.
  await rename(eventsPath(dir), join(dir, 'events.jsonl.bak'));
  const fresh = new JsonlStore(dir);
  const appended = await fresh.appendEvent(makeEvent({ event_id: 'evt_fresh' }));
  assert.equal(appended.sequence, 4);
  // The only line in the (recreated) events file is the new event.
  const events = await fresh.readEvents();
  assert.equal(events.records.length, 1);
  assert.deepEqual(events.records.map((event) => event.sequence), [4]);
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 4, findings: 1, lastSequence: 4 });

  // Same proof for findings: move the findings file away; the next
  // finding count comes from the index (1 + 1 = 2), not from a scan (0 + 1).
  await rename(findingsPath(dir), join(dir, 'findings.jsonl.bak'));
  const fresh2 = new JsonlStore(dir);
  await fresh2.appendFinding(makeFinding({ finding_id: 'finding_fresh' }));
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 4, findings: 2, lastSequence: 4 });
  const findings = await fresh2.readFindings();
  assert.equal(findings.records.length, 1);
  assert.deepEqual(findings.records.map((finding) => finding.finding_id), ['finding_fresh']);
});

test('index (FIX-01b): missing / unparseable / invalid index falls back to a full scan and rewrites a valid index', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  await seeder.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await seeder.appendEvent(makeEvent({ event_id: 'evt_02' }));

  // Each variant corrupts the index a different way; every time a FRESH
  // instance must recover by scanning (sequence/counts stay true) and
  // the fallback scan must rewrite a valid index.json.
  const variants: Array<{ label: string; content: string | null }> = [
    { label: 'deleted', content: null },
    { label: 'not json', content: '{not json' },
    { label: 'missing fields', content: '{"version":1,"events":2}' },
    { label: 'negative events', content: '{"version":1,"events":-1,"findings":0,"lastSequence":2,"updatedAt":"2026-11-30T00:00:00.000Z"}' },
    { label: 'wrong version', content: '{"version":2,"events":2,"findings":0,"lastSequence":2,"updatedAt":"2026-11-30T00:00:00.000Z"}' },
    { label: 'fractional events', content: '{"version":1,"events":2.5,"findings":0,"lastSequence":2,"updatedAt":"2026-11-30T00:00:00.000Z"}' },
    { label: 'negative lastSequence', content: '{"version":1,"events":2,"findings":0,"lastSequence":-1,"updatedAt":"2026-11-30T00:00:00.000Z"}' },
  ];
  let expectedSequence = 2;
  for (const variant of variants) {
    if (variant.content === null) {
      await rm(indexPath(dir), { force: true });
    } else {
      await writeFile(indexPath(dir), variant.content, 'utf8');
    }
    const fresh = new JsonlStore(dir);
    const appended = await fresh.appendEvent(makeEvent({ event_id: `evt_after_${variant.label}` }));
    expectedSequence += 1;
    assert.equal(appended.sequence, expectedSequence, `variant: ${variant.label}`);
    // The fallback scan rewrote a valid index; counts match a rebuild.
    const onDisk = await readIndexFile(dir);
    assert.deepEqual(
      indexFields(onDisk),
      { version: 1, events: expectedSequence, findings: 0, lastSequence: expectedSequence },
      `variant: ${variant.label}`,
    );
    assert.deepEqual(indexFields(onDisk), indexFields(await rebuildIndex(dir)), `variant: ${variant.label}`);
  }
  // No event was lost across the seven fallback recoveries.
  assert.equal((await seeder.readEvents()).records.length, 9);
});

test('index (FIX-01b): isValidStoreIndex / readIndexCacheFile accept only a structurally valid index', async (t) => {
  const valid: StoreIndex = {
    version: 1, events: 3, findings: 1, lastSequence: 3, updatedAt: '2026-11-30T00:00:00.000Z',
  };
  assert.equal(isValidStoreIndex(valid), true);
  assert.equal(isValidStoreIndex({ ...valid, version: 2 }), false);
  assert.equal(isValidStoreIndex({ ...valid, events: -1 }), false);
  assert.equal(isValidStoreIndex({ ...valid, findings: 1.5 }), false);
  assert.equal(isValidStoreIndex({ ...valid, lastSequence: -1 }), false);
  assert.equal(isValidStoreIndex({ ...valid, updatedAt: 123 }), false);
  const { updatedAt: _dropped, ...missingUpdatedAt } = valid;
  assert.equal(isValidStoreIndex(missingUpdatedAt), false);
  const { findings: _dropped2, ...missingFindings } = valid;
  assert.equal(isValidStoreIndex(missingFindings), false);
  assert.equal(isValidStoreIndex(null), false);
  assert.equal(isValidStoreIndex('index'), false);
  assert.equal(isValidStoreIndex([1, 2, 3]), false);

  const dir = await tempDir(t);
  assert.equal(await readIndexCacheFile(dir), null); // missing file
  await writeFile(indexPath(dir), '{not json', 'utf8');
  assert.equal(await readIndexCacheFile(dir), null); // unparseable
  await writeFile(indexPath(dir), JSON.stringify({ ...valid, events: -1 }), 'utf8');
  assert.equal(await readIndexCacheFile(dir), null); // invalid
  await writeFile(indexPath(dir), JSON.stringify(valid), 'utf8');
  assert.deepEqual(await readIndexCacheFile(dir), valid); // valid
});

test('index (FIX-01b): init() also seeds from the on-disk index, without scanning', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  for (let i = 0; i < 3; i += 1) await seeder.appendEvent(makeEvent({ event_id: `evt_${i}` }));
  await seeder.appendFinding(makeFinding({ finding_id: 'finding_0' }));

  // Move the events file away: an init() that scanned would report 0
  // events; an init() that adopts the index reports the true counts.
  await rename(eventsPath(dir), join(dir, 'events.jsonl.bak'));
  const store = new JsonlStore(dir);
  const initIndex = await store.init();
  assert.deepEqual(indexFields(initIndex), { version: 1, events: 3, findings: 1, lastSequence: 3 });
  // And the very next append continues from the adopted lastSequence.
  const appended = await store.appendEvent(makeEvent({ event_id: 'evt_after_init' }));
  assert.equal(appended.sequence, 4);
});

test('index (FIX-01b): prune rebuilds the index; a fresh instance after prune seeds true counts', async (t) => {
  const dir = await tempDir(t);
  const store = new JsonlStore(dir);
  const now = new Date('2026-11-30T00:00:00.000Z');
  await store.appendEvent(makeEvent({ event_id: 'evt_old', timestamp: '2026-09-01T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_new', timestamp: '2026-11-29T00:00:00.000Z' }));
  await store.appendEvent(makeEvent({ event_id: 'evt_edge', timestamp: '2026-10-31T00:00:00.000Z' }));
  await store.appendFinding(makeFinding());

  const result = await pruneStore(dir, { ...createDefaultConfig(), retention_days: 30 }, now);
  assert.equal(result.deleted, 1);
  assert.equal(result.kept, 2);
  assert.equal(result.rewritten, true);
  // pruneStore's return value is unchanged by the index refresh.
  assert.equal(result.retentionDays, 30);
  // The on-disk index was rebuilt to match the pruned file (seq 1 gone,
  // max surviving sequence still 3), not left at the pre-prune counts.
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 2, findings: 1, lastSequence: 3 });
  assert.deepEqual(indexFields(await readIndexFile(dir)), indexFields(await rebuildIndex(dir)));

  // A fresh instance seeds from that rebuilt index: counts exact, and
  // the next sequence continues from the surviving maximum (3 + 1 = 4).
  const fresh = new JsonlStore(dir);
  const appended = await fresh.appendEvent(makeEvent({ event_id: 'evt_after_prune' }));
  assert.equal(appended.sequence, 4);
  assert.deepEqual(indexFields(await readIndexFile(dir)), { version: 1, events: 3, findings: 1, lastSequence: 4 });

  // A no-op prune (nothing expired) leaves the index byte-identical:
  // no rebuild is needed because nothing changed.
  const indexBefore = await readFile(indexPath(dir), 'utf8');
  const noop = await pruneStore(dir, { ...createDefaultConfig(), retention_days: 30 }, now);
  assert.equal(noop.deleted, 0);
  assert.equal(noop.rewritten, false);
  assert.equal(await readFile(indexPath(dir), 'utf8'), indexBefore);
});

test('index (FIX-01b): a valid index is adopted as-is when the JSONL was rewritten externally (documented single-writer boundary)', async (t) => {
  const dir = await tempDir(t);
  const seeder = new JsonlStore(dir);
  await seeder.appendEvent(makeEvent({ event_id: 'evt_01' }));
  await seeder.appendEvent(makeEvent({ event_id: 'evt_02' }));
  // External writer appends a valid event directly to the file WITHOUT
  // updating index.json (outside the single-writer assumption: same
  // family as the T004 cross-process race). The seed does NOT discover
  // it — this test locks that documented boundary in, it does not bless
  // the external write. A full rebuild would see sequence 99; the
  // index seed continues from the adopted lastSequence (2 + 1 = 3).
  await appendFile(eventsPath(dir), `${JSON.stringify(makeEvent({ event_id: 'evt_external', sequence: 99 }))}\n`, 'utf8');
  const fresh = new JsonlStore(dir);
  const appended = await fresh.appendEvent(makeEvent({ event_id: 'evt_03' }));
  assert.equal(appended.sequence, 3);
  const { records } = await fresh.readEvents();
  assert.deepEqual(records.map((event) => event.sequence), [1, 2, 99, 3]);
  // The in-repo rewriter (pruneStore) is the exception: it rebuilds the
  // index, so its writes ARE discovered by the next seed (see the prune
  // test above). Hand edits and other external writers are not.
});
````
--- END FILE: tests/unit/store.test.ts ---

### 29. `tests/unit/transition.test.ts`

- SHA-256：`1e0a2f697c6e5320657040f5690adf884f1ec95da33d753299850cbcc285853d`
- 字节：7276

--- START FILE: tests/unit/transition.test.ts (SHA-256: 1e0a2f697c6e5320657040f5690adf884f1ec95da33d753299850cbcc285853d) ---
````typescript
/**
 * P035-T006 transition unit tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero
 * deps). Run with `npm test` — Node 24 type-strips this .ts file
 * directly. Events are synthesized inline (no `fixtures/` — fixtures
 * belong to T007); only the fields `classifyTransition` reads are
 * varied, the rest are fixed defaults.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_SCHEMA } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import {
  classifyTransition,
  shareParentDirectory,
} from '../../src/core/transition.ts';

let seq = 0;

/** Minimal event; only the transition-relevant fields are overridden. */
function ev(
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  seq += 1;
  return {
    schema: EVENT_SCHEMA,
    event_id: `evt_${String(seq).padStart(3, '0')}`,
    timestamp: '2026-11-29T10:00:00.000Z',
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_1',
    session_quality: 'exact',
    tool_call_id: null,
    execution_id: `exec_${seq}`,
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: 0,
    duration_ms: 1,
    sequence: seq,
    ...overrides,
  };
}

/** Anchor of the default trace: the monorepo root. */
const ANCHOR = '/work/monorepo';

test('REPO_SWITCH: both repo roots known and different', () => {
  const prev = ev({ repo_root: '/work/repo-a' });
  const next = ev({ cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'REPO_SWITCH');
});

test('REPO_SWITCH beats ANCHOR_RETURN when the anchor is in another repo', () => {
  const prev = ev({ cwd: '/work/repo-a', cwd_key: '/work/repo-a', repo_root: '/work/repo-a' });
  // Next lands exactly on the anchor directory, but its repo root differs.
  const next = ev({ repo_root: '/work/repo-b' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'REPO_SWITCH');
});

test('REPO_SWITCH: one repo root null is not a switch', () => {
  const prev = ev({ repo_root: '/work/monorepo' });
  const next = ev({ cwd: '/elsewhere', cwd_key: '/elsewhere', repo_root: null, repo_root_status: 'not_git' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SIBLING');
});

test('ANCHOR_RETURN: next cwd is the anchor, previous is elsewhere', () => {
  const prev = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  const next = ev();
  assert.equal(classifyTransition(prev, next, ANCHOR), 'ANCHOR_RETURN');
});

test('ANCHOR_RETURN: staying on the anchor is SAME_DIR, not a return', () => {
  const prev = ev();
  const next = ev();
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SAME_DIR');
});

test('ANCHOR_RETURN: no anchor (null) means no return is possible', () => {
  // Moving from /work/other onto the would-be anchor directory: with
  // an anchor this is ANCHOR_RETURN; with anchor null it falls
  // through to the spatial relation (SIBLING).
  const prev = ev({ cwd: '/work/other', cwd_key: '/work/other' });
  const next = ev();
  assert.equal(classifyTransition(prev, next, null), 'SIBLING');
  assert.equal(classifyTransition(prev, next, ANCHOR), 'ANCHOR_RETURN');
});

test('ANCHOR_RETURN beats UNRESOLVED: previous cwd unknown, next is the anchor', () => {
  const prev = ev({ cwd: null, cwd_key: null, cwd_status: 'missing' });
  const next = ev();
  assert.equal(classifyTransition(prev, next, ANCHOR), 'ANCHOR_RETURN');
});

test('UNRESOLVED: previous cwd null', () => {
  const prev = ev({ cwd: null, cwd_key: null, cwd_status: 'missing' });
  const next = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'UNRESOLVED');
});

test('UNRESOLVED: next cwd null', () => {
  const prev = ev();
  const next = ev({ cwd: null, cwd_key: null, cwd_status: 'denied' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'UNRESOLVED');
});

test('UNRESOLVED: both cwds null', () => {
  const prev = ev({ cwd: null, cwd_key: null, cwd_status: 'missing' });
  const next = ev({ cwd: null, cwd_key: null, cwd_status: 'missing' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'UNRESOLVED');
});

test('SAME_DIR: equal cwd_key', () => {
  const prev = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  const next = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SAME_DIR');
});

test('SAME_DIR: Windows keys are case-insensitive', () => {
  const prev = ev({ cwd: 'C:\\Repo', cwd_key: 'c:\\repo', repo_root: null, repo_root_status: 'not_git' });
  const next = ev({ cwd: 'c:\\REPO', cwd_key: 'c:\\repo', repo_root: null, repo_root_status: 'not_git' });
  assert.equal(
    classifyTransition(prev, next, 'c:\\repo', { platform: 'win32' }),
    'SAME_DIR',
  );
});

test('DESCENDANT: next cwd is below the previous cwd', () => {
  const prev = ev();
  const next = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'DESCENDANT');
});

test('ANCESTOR: previous cwd is below the next cwd (next is not the anchor)', () => {
  // Note: moving up ONTO the anchor is ANCHOR_RETURN (priority), so
  // the ANCESTOR case needs a next cwd that is an ancestor but not
  // the anchor itself.
  const prev = ev({ cwd: '/work/monorepo/apps/web/deep', cwd_key: '/work/monorepo/apps/web/deep' });
  const next = ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'ANCESTOR');
});

test('SIBLING: same parent directory (prototypical case)', () => {
  const prev = ev({
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const next = ev({
    cwd: '/work/monorepo/apps/api',
    cwd_key: '/work/monorepo/apps/api',
  });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SIBLING');
  assert.equal(
    shareParentDirectory('/work/monorepo/apps/web', '/work/monorepo/apps/api'),
    true,
  );
});

test('SIBLING: different parents are still SIBLING (documented remainder rule)', () => {
  const prev = ev({
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const next = ev({ cwd: '/opt/other', cwd_key: '/opt/other', repo_root: null, repo_root_status: 'not_git' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SIBLING');
  assert.equal(
    shareParentDirectory('/work/monorepo/apps/web', '/opt/other'),
    false,
  );
});

test('string-prefix trap: /work/apps2 is NOT a descendant of /work/apps', () => {
  // A naive string-prefix check would call this DESCENDANT
  // ('/work/apps2'.startsWith('/work/apps')); path.relative says
  // otherwise, so the pair is SIBLING.
  const prev = ev({ cwd: '/work/apps', cwd_key: '/work/apps' });
  const next = ev({ cwd: '/work/apps2', cwd_key: '/work/apps2' });
  assert.equal(classifyTransition(prev, next, ANCHOR), 'SIBLING');
});
````
--- END FILE: tests/unit/transition.test.ts ---

### 30. `tests/unit/windows-paths.test.ts`

- SHA-256：`9967807cab30ef7f1445d1124e4c5eef407111f8938818823e0fee9bb6af8ecf`
- 字节：8720

--- START FILE: tests/unit/windows-paths.test.ts (SHA-256: 9967807cab30ef7f1445d1124e4c5eef407111f8938818823e0fee9bb6af8ecf) ---
````typescript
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
  // Literal POSIX directory named `C:\Users\sam\RunScope`.
  const winDir = join(dir, 'C:\\Users\\sam\\RunScope');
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
  const winDir = join(dir, 'C:\\Users\\sam\\RunScope');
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
````
--- END FILE: tests/unit/windows-paths.test.ts ---
