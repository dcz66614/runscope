/**
 * P035 RunScope — OpenCode 1.19.6 server plugin (PluginModule shape; T013 FIX-07).
 *
 * Install (project-local, read-only observer):
 *   `runscope install opencode --project` copies this file to
 *   `<project>/.opencode/plugins/runscope/index.ts` AND copies the
 *   adapter plus its whole dependency closure into
 *   `<project>/.opencode/plugins/runscope/vendor/` (the adapter in
 *   `vendor/adapters/opencode.ts`, its core/store dependencies in
 *   `vendor/core/` and `vendor/store/`, mirroring the RunScope
 *   source tree so the adapter's own relative imports resolve
 *   unchanged). The installed plugin is therefore SELF-CONTAINED:
 *   it imports `./vendor/adapters/opencode.ts` and works in any
 *   clean project — it never reads the RunScope checkout, never
 *   needs a `<project>/src/adapters/opencode.ts`, and no manual
 *   import fix is ever required. (FIX-R1-01: the previous file
 *   imported `../../src/adapters/opencode.ts`, which resolved to a
 *   nonexistent `<project>/.opencode/src/adapters/opencode.ts`
 *   after install; the T013-FIX-07 warm test masked it with an
 *   artificial `.opencode/src` symlink that the installer never
 *   created. That test is superseded by the clean-project
 *   regression test in `tests/integration/opencode-plugin-install.test.ts`.)
 *   The installer also adds
 *   `"./.opencode/plugins/runscope"` to the `plugin` array in
 *   `<project>/opencode.json` (or `opencode.jsonc` when that is the config
 *   file in use; a missing file is created, an existing one is merged,
 *   never overwritten). The declaration key is `plugin` (singular) and
 *   the entry is a plain string path to the plugin directory — OpenCode
 *   1.19.6 resolves the directory to its `index.ts`. Verified on 1.19.6:
 *   a bare copy into `.opencode/plugins/` with no declaration is NOT
 *   discovered (`debug config` shows `"plugin": []`).
 *   2. Set the store directory before starting OpenCode, e.g.
 *      `RUNSCOPE_STORE_DIR=$HOME/.local/state/runscope opencode`.
 *      Without it the plugin still loads but persists nothing (it
 *      warns once at setup; events are built and dropped).
 *   3. Plugin options (`storeDir`, `workspaceId`) arrive via the
 *      `[spec, options]` tuple form of the `plugin` key, e.g.
 *      `"plugin": [["./.opencode/plugins/runscope",
 *      {"storeDir": "...", "workspaceId": "..."}]]`
 *      (`PluginOptions` is `Record<string, unknown>` on 1.19.6). The
 *      verified install path writes the plain string form and passes
 *      no options — use `RUNSCOPE_STORE_DIR` instead.
 *   4. First load after install is slow AND may stall: OpenCode
 *      installs the plugin SDK (`@opencode-ai/plugin`) into
 *      `.opencode/node_modules` on first load (observed even for a
 *      plugin that imports nothing from it), then that first process
 *      may never proceed to import the plugin (observed to 300 s on
 *      this VM — kill it and run OpenCode again; later starts are
 *      fast). See the LIVE STATUS paragraph below and
 *      `evidence/test-logs/t013-fix03-opencode-probe.md` §2 (R2).
 *
 * Shape (verified on 1.19.6 — see
 * `evidence/test-logs/t013-fix03-opencode-probe.md` §2 R3 and
 * `evidence/test-logs/t013-fix07-opencode-pluginmodule.md`):
 *   `export default { id: "runscope", server: async (input, options)
 *   => ({ event: async ({ event }) => { … } }) }`
 *   No SDK value import is needed — or possible: the installed SDK
 *   `@opencode-ai/plugin@1.19.6` root exports only `tool`; `Plugin`
 *   there is a TYPE, not a value, so `import { Plugin } from
 *   "@opencode/plugin"` + `Plugin.define(…)` fails to link — and
 *   OpenCode swallows the failure silently (no error in `--print-logs`
 *   or `opencode.log`, plugin still listed in config). Do NOT re-add
 *   an SDK import. There is also no `ctx.shell.hook("create.before")`
 *   on 1.19.6. `PluginInput` is `{ client, project, directory,
 *   worktree, … }` — there is NO `workspaceID` on it.
 *
 * What it does: returns ONE `event` hook. Only
 * `event.type === "session.next.shell.started"` builds a
 * `runscope.event/v1` (via `createOpencodeShellHookHandler` in
 * the bundled `vendor/adapters/opencode.ts` — all conversion,
 * classification, path resolution and privacy rules live there;
 * this file is only wiring; the bundled copy is byte-identical to
 * the RunScope source file of the same release).
 * One shell yields at most one event. `session.next.shell.ended` is
 * ignored (it carries `output`, which is never persisted), as is
 * every other event type. No `tool.execute.before` hook is
 * registered: it would fire for the same shell execution a second
 * time and double-count the call.
 *
 * cwd: `shell.started` carries NO cwd on 1.19.6, so every event is
 * recorded with `cwd: null` (`cwd_status: 'invalid'`, repo root
 * unavailable — UNRESOLVED in the analyzer, no findings). No path is
 * ever guessed. The bash tool schema does have an optional `workdir`
 * parameter (1.19.6 binary strings) and the `tool.execute.before`
 * hook's output `args` is typed `any`, so a live bash payload MIGHT
 * carry a workdir — but that is unverified, and recovering cwd that
 * way would need `callID` correlation with the `shell.started`
 * event plus dedup. It is a possible future recovery path, NOT
 * implemented here (coordinator decision).
 *
 * Session: `shell.started` DOES carry a real `sessionID`, but every
 * event keeps `session_id: null` (frozen T009 design, workspace-level
 * timeline only). Whether that `sessionID` is stable per shell and
 * consistent across one session's events has NOT been probed (it
 * would take a live session running several shells); do not enable
 * it without a reviewed decision. `callID` likewise never becomes a
 * tool call id.
 *
 * workspaceId: an explicit `options.workspaceId` (tuple form) wins;
 * otherwise the project directory `input.directory` is the workspace
 * anchor. That is a directory path used as the anchor — NOT an
 * OpenCode workspace id (`PluginInput` has none).
 *
 * What it NEVER does (PROJECT_BOOK §2.2, §10.8–§10.9): it never
 * assigns to any event field, never changes approval, sandbox,
 * permissions or the tool result, and never persists the raw command,
 * stdout, stderr, env, prompt or transcript. Session is never faked:
 * every event has `session_id: null` with `session_quality:
 * 'workspace'/'unknown'` (workspace-level timeline only — see
 * `src/adapters/opencode.ts`).
 *
 * Uninstall guard (F-04): `runscope uninstall` only deletes this
 * file (and its `vendor/` directory) when it carries BOTH markers
 * — the `id: "runscope"` plugin id and the adapter import
 * (`createOpencodeShellHookHandler` from `.../adapters/opencode`).
 * Keep both in this file.
 *
 * LIVE STATUS (2026-11-30, P035-T013-FIX-07 — see
 * `evidence/test-logs/t013-fix07-opencode-pluginmodule.md`): the
 * file was rewritten to the 1.19.6 `PluginModule` shape and imports
 * cleanly under warm `debug config` and `serve` on this VM (top-level
 * log line below is the import evidence). Whether the `event` hook
 * actually fires on a live shell is PENDING one bounded `opencode
 * run` probe (the reverse-proxy model route was unavailable when
 * this card ran); see that record for the retest conditions.
 *
 * Sample events produced through this plugin are synthetic
 * (`synthetic: true`); see `evidence/adapters/opencode-samples.jsonl`.
 */

import { createOpencodeShellHookHandler } from "./vendor/adapters/opencode.ts";

// Import evidence: this line fires when OpenCode imports the module.
// (FIX-03 probes: a listed plugin with no error is NOT import proof;
// this log line is the proof. It is the only top-level side effect.)
console.log(
  "[runscope] plugin loaded (OpenCode 1.19.6 PluginModule, id runscope)",
);

/**
 * Minimal structural view of the 1.19.6 `PluginInput` fields this
 * file reads. (`PluginInput` also carries `client`, `project` and
 * `worktree`; none of them is read here. There is no `workspaceID`.)
 */
interface RunScopePluginInput {
  /** Project directory — the workspace anchor when no option is given. */
  directory: string;
}

export default {
  id: "runscope",
  server: async (
    input: RunScopePluginInput,
    options?: Record<string, unknown>,
  ): Promise<{
    event: (input: { event: unknown }) => Promise<void>;
  }> => {
    // Plugin options (from the `[spec, options]` tuple form), then
    // the RUNSCOPE_STORE_DIR environment variable. Both are optional;
    // without either, events are built but not persisted.
    const opts = options ?? {};
    const storeDir =
      typeof opts["storeDir"] === "string" && opts["storeDir"].length > 0
        ? opts["storeDir"]
        : typeof process.env["RUNSCOPE_STORE_DIR"] === "string" &&
            process.env["RUNSCOPE_STORE_DIR"].length > 0
          ? process.env["RUNSCOPE_STORE_DIR"]
          : undefined;
    // Explicit option wins; otherwise the project directory is the
    // workspace anchor (NOT an OpenCode workspace id — PluginInput
    // has none on 1.19.6).
    const workspaceId =
      typeof opts["workspaceId"] === "string" &&
      opts["workspaceId"].length > 0
        ? opts["workspaceId"]
        : typeof input.directory === "string" &&
            input.directory.length > 0
          ? input.directory
          : undefined;
    if (storeDir === undefined) {
      console.warn(
        "[runscope] RUNSCOPE_STORE_DIR is not set (and no storeDir plugin option was given); shell events will be observed but not persisted.",
      );
    }
    const handler = createOpencodeShellHookHandler({
      ...(storeDir !== undefined ? { storeDir } : {}),
      ...(workspaceId !== undefined ? { workspaceId } : {}),
    });
    return {
      // ONE hook only. The adapter filters on
      // `session.next.shell.started` and ignores `shell.ended` and
      // every other event type; the handler never throws and never
      // mutates its input (read-only observer).
      event: async ({ event }: { event: unknown }): Promise<void> => {
        await handler({ event });
      },
    };
  },
};
