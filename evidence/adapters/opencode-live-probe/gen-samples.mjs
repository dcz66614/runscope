// P035-T009 synthetic sample generator (NOT a live observation).
// Feeds 3 synthetic `create.before` payloads (pwd / ls / cd sub && pwd)
// through the REAL adapter `opencodeShellCreateBeforeToEvent`, writes
// one JSONL line per event to evidence/adapters/opencode-samples.jsonl
// (each line: synthetic:true + command SHA-256 + the event), and feeds
// the 3 events to the FROZEN analyzer to prove 0 session-level findings.
// Run: node evidence/adapters/opencode-live-probe/gen-samples.mjs
// All commands/cwds are synthetic; no live OpenCode call is made here.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { opencodeShellCreateBeforeToEvent } from '../../../src/adapters/opencode.ts';
import { analyzeEvents } from '../../../src/core/analyzer.ts';

const PROJ =
  '/home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-live-probe/proj';
const OUT =
  '/home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-samples.jsonl';

const calls = [
  { command: 'pwd', cwd: PROJ },
  { command: 'ls', cwd: PROJ },
  { command: 'cd sub && pwd', cwd: `${PROJ}/sub` },
];

const lines = [];
const events = [];
let ms = Date.UTC(2026, 10, 30, 5, 0, 0);
for (const call of calls) {
  const result = opencodeShellCreateBeforeToEvent(
    {
      command: call.command,
      cwd: call.cwd,
      timeout: 30000,
      shell: '/bin/bash',
      env: { SYNTHETIC_PROBE: '1' },
    },
    { workspaceId: 'ws_synth_009', now: () => new Date((ms += 1000)) },
  );
  if (result.kind !== 'event') throw new Error(`not an event: ${result.reason}`);
  events.push(result.event);
  lines.push(
    JSON.stringify({
      synthetic: true,
      hook_event: 'create.before',
      command_sha256: createHash('sha256').update(call.command).digest('hex'),
      event: result.event,
    }),
  );
}
writeFileSync(OUT, lines.join('\n') + '\n', 'utf8');
const { findings, transitions } = analyzeEvents(events);
console.log(`samples lines: ${lines.length}`);
console.log(`events: ${events.length}`);
console.log(
  `kinds: ${events.map((e) => e.command_kind).join(',')} families: ${events.map((e) => e.command_family).join(',')}`,
);
console.log(
  `session_ids: ${events.map((e) => String(e.session_id)).join(',')} qualities: ${[...new Set(events.map((e) => e.session_quality))].join(',')}`,
);
console.log(`transitions: ${transitions.length} findings: ${findings.length}`);
console.log(`wrote ${OUT}`);
