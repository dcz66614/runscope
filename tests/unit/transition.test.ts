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
