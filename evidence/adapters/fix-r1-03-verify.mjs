/**
 * P035 FIX-R1-03 — live verification assertions (read-only checker).
 *
 * Usage:
 *   node evidence/adapters/fix-r1-03-verify.mjs <raw-log> <store-events.jsonl> <run-log>
 *
 * Reads the RAW hook payload log (kept in /tmp, NEVER committed — it
 * contains original command text and tool output), the RunScope store
 * events.jsonl produced by the real adapter, and the `codex exec`
 * run log. Prints one PASS/FAIL line per assertion.
 *
 * PRIVACY: this script NEVER prints a raw command, tool output, env
 * value, prompt or transcript. Commands are compared by SHA-256 only;
 * session/tool ids are printed (they are opaque identifiers, not
 * content). Exit code is 0 iff every assertion passes.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [rawPath, storePath, runPath] = process.argv.slice(2);
if (!rawPath || !storePath || !runPath) {
  console.error('usage: fix-r1-03-verify.mjs <raw-log> <store-events.jsonl> <run-log>');
  process.exit(2);
}

const EXPECTED_COMMANDS = ['pwd', 'ls', 'cd sub && pwd'];
const EXPECTED_COMMAND_SHA256 = EXPECTED_COMMANDS.map((c) =>
  createHash('sha256').update(c, 'utf8').digest('hex'),
);
const FORBIDDEN_KEYS = ['command_text', 'stdout', 'stderr', 'env', 'prompt', 'transcript'];

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const rawLines = readFileSync(rawPath, 'utf8').trim().split('\n').filter(Boolean);
const raw = rawLines.map((l) => JSON.parse(l));
const storeLines = readFileSync(storePath, 'utf8').trim().split('\n').filter(Boolean);
const events = storeLines.map((l) => JSON.parse(l));
const runLog = readFileSync(runPath, 'utf8');
const storeText = readFileSync(storePath, 'utf8');

// --- run log: real shell calls executed, no host failure --------------------
const routerErrors = (runLog.match(/ERROR codex_core::tools::router/g) ?? []).length;
check('run-log: 0 router ERROR lines', routerErrors === 0, `${routerErrors} found`);
check(
  'run-log: no code-mode-host spawn failure',
  !runLog.includes('failed to spawn code-mode host'),
);
const sessionMatch = runLog.match(/^session id: (\S+)$/m);
check('run-log: session id printed', sessionMatch !== null);
const runSessionId = sessionMatch?.[1] ?? null;
const execBlocks = (runLog.match(/^exec\n\/bin\/bash -lc /gm) ?? []).length;
check('run-log: exactly 3 shell tool calls executed', execBlocks === 3, `${execBlocks} exec blocks`);
check('run-log: model reported all three outputs', runLog.includes('/tmp/p035-fix-r1-03-live/proj/sub'));

// --- raw hook payloads: shape, pairing, no rewrite -------------------------
check('raw: exactly 6 hook payloads (3 Pre + 3 Post)', raw.length === 6, `${raw.length} lines`);
const pres = raw.filter((p) => p.hook_event_name === 'PreToolUse');
const posts = raw.filter((p) => p.hook_event_name === 'PostToolUse');
check('raw: 3 PreToolUse payloads', pres.length === 3, `${pres.length}`);
check('raw: 3 PostToolUse payloads', posts.length === 3, `${posts.length}`);
check('raw: every payload tool_name is Bash', raw.every((p) => p.tool_name === 'Bash'));
const sessionIds = new Set(raw.map((p) => p.session_id));
check(
  'raw: exactly 1 distinct session_id, equal to run-log session id',
  sessionIds.size === 1 && sessionIds.has(runSessionId),
  `distinct=${sessionIds.size}`,
);
const preIds = pres.map((p) => p.tool_use_id);
const postIds = posts.map((p) => p.tool_use_id);
check(
  'raw: 3 distinct tool_use_ids on Pre',
  new Set(preIds).size === 3 && preIds.every((id) => typeof id === 'string' && id.length > 0),
);
check(
  'raw: Post tool_use_ids pair 1:1 with Pre (same set, same order)',
  JSON.stringify([...postIds].sort()) === JSON.stringify([...preIds].sort()) &&
    JSON.stringify(postIds) === JSON.stringify(preIds),
);
check(
  'raw: Pre/Post cwd identical per tool_use_id',
  pres.every((pre) => {
    const post = posts.find((p) => p.tool_use_id === pre.tool_use_id);
    return post !== undefined && post.cwd === pre.cwd;
  }),
);
check('raw: every payload carries a string cwd', raw.every((p) => typeof p.cwd === 'string'));
check(
  'raw: Pre commands match expected commands by SHA-256 (no rewrite), in order',
  pres.every((pre, i) => sha256(pre.tool_input?.command ?? '') === EXPECTED_COMMAND_SHA256[i]),
  `got sha256: ${pres.map((p) => sha256(p.tool_input?.command ?? '').slice(0, 12)).join(',')}`,
);
check(
  'raw: Post payloads carry tool_response (real execution observed)',
  posts.every((p) => 'tool_response' in p),
);

// --- store events: one per real call, fields bound, no leak -----------------
check('store: exactly 3 events (one per real call)', events.length === 3, `${events.length}`);
check('store: all events schema runscope.event/v1, adapter codex', events.every(
  (e) => e.schema === 'runscope.event/v1' && e.adapter === 'codex',
));
check(
  'store: all session_id equal raw session_id',
  events.every((e) => e.session_id === runSessionId),
);
check(
  'store: all session_quality exact',
  events.every((e) => e.session_quality === 'exact'),
);
const eventCallIds = events.map((e) => e.tool_call_id);
check(
  'store: tool_call_id set equals raw tool_use_id set (1:1, no duplicates)',
  JSON.stringify([...eventCallIds].sort()) === JSON.stringify([...preIds].sort()) &&
    new Set(eventCallIds).size === 3,
);
check(
  'store: cwd equals raw Pre cwd per tool_call_id',
  events.every((e) => {
    const pre = pres.find((p) => p.tool_use_id === e.tool_call_id);
    return pre !== undefined && e.cwd === pre.cwd;
  }),
);
check(
  'store: cwd_status resolved on all events',
  events.every((e) => e.cwd_status === 'resolved'),
);
check(
  'store: sequences strictly increasing 1..3',
  JSON.stringify(events.map((e) => e.sequence)) === JSON.stringify([1, 2, 3]),
);
const eventKeys = events.flatMap((e) => Object.keys(e));
check(
  'store: no forbidden keys (command_text/stdout/stderr/env/prompt/transcript)',
  FORBIDDEN_KEYS.every((k) => !eventKeys.includes(k)),
);
check(
  'store: compound command text absent (no raw command leak)',
  !storeText.includes('cd sub && pwd'),
);
check(
  'store: no event value outside kind/family equals any expected raw command',
  events.every((e) =>
    Object.entries(e).every(
      ([k, v]) =>
        k === 'command_kind' || k === 'command_family' || !EXPECTED_COMMANDS.includes(v),
    ),
  ),
);
check(
  'store: exit_code/duration_ms null (documented Post no-op limitation, see codex.ts header)',
  events.every((e) => e.exit_code === null && e.duration_ms === null),
);

console.log(failures === 0 ? 'RESULT: ALL CHECKS PASSED' : `RESULT: ${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
