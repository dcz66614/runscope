// P035-T009 LIVE PROBE ONLY, variant 3 (import-time + setup logging).
// Logs at module top level (proves the file was imported) and in setup
// (proves the plugin was initialised). Read-only observer; never assigns
// to event.command/cwd/timeout/env; logs command SHA-256 only.
import { appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Plugin } from '@opencode/plugin';

const LOG = '/home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-live-probe/hook-events-live.jsonl';

function log(obj: Record<string, unknown>): void {
  appendFileSync(LOG, JSON.stringify(obj) + '\n', 'utf8');
}

log({ probe: 'module-loaded', synthetic: true, at: new Date().toISOString() });

export default Plugin.define({
  id: 'runscope-live-probe',
  async setup(ctx) {
    log({ probe: 'setup', synthetic: true, at: new Date().toISOString() });
    await ctx.shell.hook('create.before', (event) => {
      const snapshot = JSON.stringify({
        command_sha256: createHash('sha256').update(String(event.command ?? '')).digest('hex'),
        cwd: event.cwd,
        shell: event.shell,
        timeout: event.timeout,
        has_env: event.env !== undefined && event.env !== null,
      });
      log({ probe: 'create.before', synthetic: true, at: new Date().toISOString(), event: JSON.parse(snapshot) });
    });
  },
});
