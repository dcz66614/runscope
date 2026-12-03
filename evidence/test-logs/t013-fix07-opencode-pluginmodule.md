# P035-T013-FIX-07 — OpenCode 1.19.6 PluginModule redesign: design note + probe record

- **Task:** P035-T013-FIX-07 (P1 F-03 R3 — the real plugin file could not import on OpenCode 1.19.6)
- **Base:** `03951dd` (FIX-03 partial merged: install declaration fixed)
- **Date:** 2026-11-30 (UTC). Worker session implemented the redesign; the coordinator
  verified it personally (code read, full suite re-run, warm probes re-run) after the
  worker stopped on a timed-out approval before committing. The model-trigger probe
  was NOT run (see §4): the reverse-proxy model route was down (Sam's PC off).
- **Status:** redesign implemented + import verified warm; live `event`-hook firing PENDING.

## 1. What was wrong (FIX-03 R3, confirmed)

The shipped plugin used `import { Plugin } from "@opencode/plugin"` +
`Plugin.define(…)` + `ctx.shell.hook("create.before", …)`. On 1.19.6 that API has
no runtime value: the installed SDK `@opencode-ai/plugin@1.19.6`
`dist/index.js` exports only `["tool"]` (direct `bun`/`node` import, verified
independently by the coordinator on the T009 probe copy); `Plugin` there is a
TYPE (`dist/index.d.ts`: `export type Plugin = (input, options) =>
Promise<Hooks>`). The loader itself requires a default export that is an
object with `server()` (run-4 log, FIX-03: `failed to load plugin …
must default export an object with server()`).

## 2. The 1.19.6 shape (implemented)

```ts
export default {
  id: "runscope",
  server: async (input, options) => ({
    event: async ({ event }) => { /* … */ },
  }),
};
```

- No SDK value import (none exists to import). Top-level side effect is one
  `console.log("[runscope] plugin loaded (OpenCode 1.19.6 PluginModule, id runscope)")`
  line — the import evidence (a listed plugin with no error is NOT proof).
- Only `event.type === "session.next.shell.started"` builds an event, via
  `createOpencodeShellHookHandler` in `src/adapters/opencode.ts`
  (`handleOpenCodeServerEvent`). `shell.ended` is ignored (it carries `output`,
  never persisted), as is every other event type. One shell yields at most one
  event. No `tool.execute.before` hook is registered (it would double-count).
- `workspaceId`: explicit `options.workspaceId` (tuple form `[spec, options]`)
  wins; otherwise `input.directory` (project directory) is the workspace anchor
  — NOT an OpenCode workspace id (`PluginInput` has none on 1.19.6).
- `session_id` is ALWAYS null (frozen T009 design, workspace-level timeline
  only). `shell.started` DOES carry a real `sessionID`, but it is dropped at
  the adapter boundary; `callID` never becomes `tool_call_id` (always null).
- `cwd`: `shell.started` carries NO cwd on 1.19.6, so every live event is
  recorded with `cwd: null` + `cwd_status: 'invalid'` (UNRESOLVED in the
  analyzer, no findings). No path is ever guessed.
- F-04 uninstall-guard markers are preserved in the plugin file:
  `id: "runscope"` + `createOpencodeShellHookHandler` / `adapters/opencode` import.

## 3. Probe results (all personally run; zero model calls)

Probe project: `/tmp/p035-fix07-probe/proj` (verbatim real plugin file +
`.opencode/src` symlink to the worktree `src/`; `opencode.json` declares
`"./.opencode/plugins/runscope"`).

| Run | Command | Result |
|---|---|---|
| run 1 (cold) | `opencode debug config --print-logs`, timeout 180 | **exit 124** (stall; R2 reproduced on the new shape). `.opencode/node_modules` installed (29 items). Log: `run1-cold.log` |
| run 2 (warm, coordinator) | `opencode debug config --print-logs`, timeout 30 | **exit 0 in 2.05 s**; `"plugin"` lists the RunScope file; top-level `[runscope] plugin loaded …` line present; `RUNSCOPE_STORE_DIR` warning (unset, expected). Log: `run2-warm-debug.log` |
| run 3 (warm serve, coordinator) | `timeout 15 opencode serve` | **listening on http://127.0.0.1:4096**; no plugin line on bare start (project instance not yet loaded). Log: `run3-warm-serve.log` |
| run 4 (warm serve + session, coordinator) | `serve` (detached) + `POST /session {}` | **Session created, cost 0, no prompt** (`ses_dd51feb0cffeEFtXrgDHpEqsjl`); serve log then shows `[runscope] plugin loaded …` + store-dir warning. Log: `run4-warm-serve-session.log` |

Acceptance verdict: warm `debug config` ≤30 s + plugin listed ✓; `serve`
listening + plugin top-level log ✓ (after a session triggers instance load);
real plugin file imports ✓ (byte-identical to the worktree file).
`npm test` **471/471**, `npm run typecheck` exit 0, `npm run build` exit 0
(coordinator re-runs; logs `t013-fix07-test.log`, `t013-fix07-typecheck.log`,
`t013-fix07-build.log`).

## 4. Decisions (FIX-03 probe record §4)

1. **Upgrade route — NO.** `opencode-ai` latest is 1.19.6 (no newer 1.x).
   `@opencode/plugin@2.4.3` has a runtime `Plugin.define`, but it is the
   OpenCode 2.x line (depends on `@opencode/* 2.4.3`, effect 4.1.0); no
   evidence the 1.19.6 loader accepts it. 2.x is a host-major-version
   change, listed as an alternative only.
2. **cwd recovery via `tool.execute.before` — UNVERIFIED, NOT implemented.**
   Static evidence only: the 1.19.6 binary strings show the bash tool schema
   has an optional `workdir` parameter; SDK types leave
   `tool.execute.before` output `args` as `any`. Whether a live bash payload
   carries a workdir is unknown. Registering that hook would double-count
   without `callID` correlation + dedup. Coordinator decision required.
3. **sessionID — DISCARDED, stability UNPROBED.** Whether the id is stable
   per shell and consistent across one session's events was not probed (needs
   a live session running several shells). Do not enable without a reviewed
   decision.
4. **Trigger verification — PENDING.** Whether the `event` hook actually fires
   on a live shell needs one bounded `opencode run` probe (trivial prompt,
   e.g. `pwd`; timeout 120 s). It was not run: Sam's PC (WorkBuddy relay,
   `http://100.94.215.83:5390`) was unreachable at ~05:15 GMT 2026-11-30
   (relay `/health` empty after 8 s timeout = PC off, past the ~04:57 GMT
   shutdown), so the free model route was down. **Retest conditions:** PC on
   + relay `/health` OK; fresh probe project (or the FIX-07 one, warm);
   `RUNSCOPE_STORE_DIR` set to an empty store; `opencode run -m
   opencode/hy4-flash-free "run pwd"` with a 120 s timeout; expect exactly
   one `shell.started` → one event in the store (`cwd: null`, `session_id:
   null`, `command_kind: PATH_PROBE`). If the first run stalls (R2 cold
   load), kill it and re-run warm.
5. **Cold first-load stall (R2) — OpenCode-side, NOT fixed here.** First load
   installs the SDK then the process may never resume (observed to 300 s).
   Installer warming (run one `debug config` at install time) is a separate
   product decision (slow, networked, needs the binary present). Retest
   condition: fresh project → `debug config` (expect stall, kill) → `debug
   config` again (expect ≤30 s + import).

## 5. Consequences for the release

- The OpenCode adapter now LOADS on 1.19.6 (warm) and its wire handling is
  unit-tested (7 new tests), but **no live `shell.started` has ever been
  observed**: the adapter's live behaviour is still unverified, same as
  before, only the import blocker is gone. `LIMITATIONS.md` (T014) must say
  so, and must state that live OpenCode events are cwd-null (UNRESOLVED, no
  findings) until cwd recovery is decided.
- The Codex adapter remains the first full adapter; OpenCode stays secondary.
