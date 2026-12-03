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
