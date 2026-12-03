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
