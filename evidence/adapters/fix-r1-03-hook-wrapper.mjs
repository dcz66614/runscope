/**
 * P035 FIX-R1-03 — Codex live probe hook wrapper (temporary probe ONLY).
 *
 * Codex invokes this script with one hook JSON object on stdin.
 * The script:
 *   1. reads stdin fully;
 *   2. appends the RAW payload verbatim (one line) to the file named by
 *      RUNSCOPE_FIX_R1_03_RAW_LOG — /tmp only, NEVER committed: the raw
 *      payload contains the original command text and possibly output,
 *      which RunScope must never persist (PROJECT_BOOK §7.1);
 *   3. pipes the same stdin to the REAL RunScope adapter entrypoint
 *      (`src/adapters/codex.ts`) with RUNSCOPE_STORE_DIR /
 *      RUNSCOPE_WORKSPACE_ROOT / RUNSCOPE_WORKSPACE_ID from the
 *      environment, so the stored event is produced by the shipped
 *      adapter code, not by this wrapper;
 *   4. exits 0 with empty stdout in all cases, so the hook can never
 *      block, rewrite, or add context to the tool call.
 *
 * The wrapper itself never classifies, never edits the payload, and
 * never writes anything except the /tmp raw log (step 2) and the
 * adapter's own store append (step 3, done by the adapter).
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const REPO_ROOT = '/home/hatch/workspace/projects/P035-runscope';
const ADAPTER_PATH = `${REPO_ROOT}/src/adapters/codex.ts`;

let stdinText = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  stdinText += chunk;
});
process.stdin.on('end', () => {
  const rawLog = process.env['RUNSCOPE_FIX_R1_03_RAW_LOG'];
  if (rawLog !== undefined && rawLog !== '') {
    try {
      appendFileSync(rawLog, `${stdinText.replace(/\n$/, '')}\n`, 'utf8');
    } catch {
      // A raw-log failure must never block the tool call; the adapter
      // run below still proceeds.
    }
  }
  const run = spawnSync(
    process.execPath,
    [ADAPTER_PATH],
    {
      input: stdinText,
      encoding: 'utf8',
      env: { ...process.env },
      stdio: ['pipe', 'ignore', 'inherit'],
    },
  );
  // Adapter exit code is ignored by design: the hook must exit 0
  // with empty stdout whatever the adapter did (see codex.ts header).
  void run;
  process.exit(0);
});
