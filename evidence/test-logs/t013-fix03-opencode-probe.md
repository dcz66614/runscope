# P035-T013-FIX-03 — OpenCode 1.19.6 probe record

- Task: P035-T013-FIX-03 (F-03: OpenCode install path does not work on 1.19.6).
- Date: 2026-11-30 UTC. Binary: `/home/hatch/.npm-global/bin/opencode` 1.19.6.
- Rules obeyed: NO `opencode run`, NO `codex exec`, NO model call anywhere.
  All probes are `debug config` / `serve` (local diagnostics) plus one
  `POST /session` with no prompt (cost 0, tokens 0). No tokens burned.
- Probe projects lived in `/tmp/p035-fix03-probe/` (reclaimed across VM
  restarts — this file is the surviving record; run logs for the key
  runs are committed next to it as `t013-fix03-run*.log`).

## 1. Probe matrix (all runs on 1.19.6)

Legend: "imported" = the plugin file's top-level log line fired
(positive import evidence). "listed" = `debug config` output contains
the plugin in `"plugin"`. "shape error" = `failed to load plugin …
must default export an object with server()`.

| Run | Setup | Command | Result |
|---|---|---|---|
| 1 | proj, plain-object probe + declaration | `debug config --pure` | EXIT 0, plugin resolved to `file://…/index.ts` |
| 2 | proj, same | `debug config` (timeout 40) | EXIT 124, never imported, last log = loading `.opencode/opencode.jsonc` |
| 3 | proj, same | `debug config` under `strace -f` (timeout 25) | EXIT 124; see §2 |
| 4 | proj, same (warm) | `debug config` | EXIT 0, **2–3 s**, imported, shape error (expected: plain object) |
| 5 | proj3 (fresh), plain-object probe + declaration | `debug config --pure` | EXIT 0, 3.2 s; `.opencode/node_modules` NOT created → `--pure` skips the install |
| 6 | proj3, same (cold) | `debug config` (timeout 180) | EXIT 124, never imported (node_modules complete afterwards: 3649 files, identical to proj) |
| 7 | proj3, same | `debug config` from `$HOME` (wrong cwd — INVALID run, disregard) | EXIT 0, 2 s, `"plugin": []` (no project config in scope) |
| 7b | proj3, same (warm) | `debug config` | EXIT 0, 2 s, imported |
| 8 | proj4 (fresh), plain-object probe + declaration, 15 s sampling | `debug config` (timeout 300) | EXIT 124 at 300 s; node_modules complete (3649 files, 63 MB) by t=15 s; import NEVER happened in 300 s |
| 9 | proj4, same (2nd process) | `debug config` | EXIT 0, 2 s, imported |
| 10 | proj3, VERBATIM real plugin + `src` symlink | `debug config` | EXIT 0, 2 s, listed, NO load error — but NO import evidence (real file has no top-level log; absence of error ≠ import) |
| 11 | proj3, verbatim real plugin | `serve --port 4101` (timeout 25) | **listening** on 127.0.0.1:4101; log shows only global config loads, no project config load at startup, no plugin lines |
| 12 | proj3, real plugin + top-level log line (probe variant) | `serve --port 4102` (timeout 25) | listening; import log NEVER appeared in 25 s |
| 13 | proj3, probe variant | `serve --port 4103` + `POST /session` (no prompt, cost 0) | session created; instance loaded `proj3/opencode.json` on session creation; import log STILL never appeared |
| 14 | proj3, probe variant | `debug config` | EXIT 0, 2 s, listed, no error, import log NEVER appeared |
| 15/V1 | SDK-only import (`@opencode/plugin` + `Plugin.define`) | `debug config` | no import, NO error |
| 16/V2 | adapter-only import (relative path) + plain-object export | `debug config` | **IMPORTED** + shape error |
| 17/V1b | V1 + symlink `.opencode/node_modules/@opencode/plugin` → `@opencode-ai/plugin` | `debug config` | no import, no error |
| 18/V3 | import from `@opencode-ai/plugin` | `debug config` | no import, no error |
| 19/V4 | bare import of `zod` (installed in `.opencode/node_modules`) | `debug config` | **IMPORTED** (`zod=object`) + shape error |
| 20/V5 | relative import of SDK dist (`../../node_modules/@opencode-ai/plugin/dist/index.js`) | `debug config` | no import, no error |

Direct module check (plain bun, no server):
`bun -e 'await import("./.opencode/node_modules/@opencode-ai/plugin/dist/index.js")'`
→ import OK, exported keys = `["tool"]` only. **No `Plugin` value.**

## 2. Root causes (three, distinct)

### R1 — Missing declaration (product bug, FIXED by this card)

Bare drop-in to `.opencode/plugins/` is not discovered on 1.19.6:
`debug config` shows `"plugin": []`. The declaration is the singular
key `plugin` with a plain string entry (the directory path, resolved to
`index.ts`). Fixed in `cmdInstallOpencode` + header docs; 8 new tests.

### R2 — First-process post-install stall (OpenCode-side, NOT fixable here)

The first load of a declared plugin triggers an in-process install of
`@opencode-ai/plugin@1.19.6` (63 MB, 3649 files) into
`.opencode/node_modules`, fetching tarballs from `registry.npmjs.org`
via the egress proxy (strace run 3: `CONNECT registry.npmjs.org:443`,
TLS data flowed; also `CONNECT models.opencode.ai:443`). The install
completes on disk (≤15 s with a warm npm cache; ~25 s colder) — but
**that same process never resumes**: no import, no config output,
observed to 300 s (EXIT 124, run 8). No subprocess is ever spawned
(strace: exactly 1 `execve`), no socket stays open, no CPU burn — the
process sits idle in `epoll_wait`/`futex`. The SECOND process on the
same project returns in 2–3 s with the plugin imported (runs 4, 7b, 9).
`--pure` skips the install entirely (run 5). Consequence: the
`debug config ≤ 30 s` acceptance holds WARM only; a cold first load
stalls in OpenCode's own install-await path. Retest condition: fresh
project → `debug config` (expect stall, kill it) → `debug config`
again (expect ≤30 s + import).

### R3 — Plugin API mismatch (product bug, NOT fixed — redesign needed)

The shipped plugin file imports `{ Plugin }` from `"@opencode/plugin"`
and uses `Plugin.define(…)` + `ctx.shell.hook("create.before", …)`.
On 1.19.6 that import has **no runtime export**: the installed SDK
`@opencode-ai/plugin@1.19.6` root exports only `tool`
(direct bun import: keys `["tool"]`); `Plugin` there is a TYPE
(`dist/index.d.ts`: `export type Plugin = (input, options) =>
Promise<Hooks>`), not a value. The module therefore fails to link —
and OpenCode **swallows link failures silently**: no error in
`--print-logs` stderr and zero occurrences of `failed to load plugin`
in `~/.local/share/opencode/log/opencode.log` (shape errors, by
contrast, ARE logged on stderr). The plugin stays listed in config
while never loading. Proof matrix: any file importing `Plugin` (V1,
V1b, V3, V5, real file runs 10/12/13/14) never imports; files without
that import (V2 adapter-only, V4 `zod`, plain-object runs 4/7b/9)
import fine. Changing the specifier (`@opencode-ai/plugin`, relative
dist path, symlink alias) does not help — the value does not exist.

The 1.19.6 server plugin shape (same `dist/index.d.ts`) is:

```ts
export type PluginModule = { id?: string; server: Plugin; tui?: never };
export type Plugin = (input: PluginInput, options?: PluginOptions) => Promise<Hooks>;
// Hooks include: event?: (input: { event: Event }) => Promise<void>;
// Config type confirms the declaration form:
//   plugin?: Array<string | [string, PluginOptions]>;   // string, or [spec, options] tuple
```

Shell observation on 1.19.6 goes through the `event` hook; the
`Event` union (`@opencode-ai/sdk/dist/v2/gen/types.gen.d.ts`) has:

```ts
EventSessionNextShellStarted = { type: "session.next.shell.started",
  properties: { timestamp, sessionID, messageID, callID, command } };  // NO cwd
EventSessionNextShellEnded   = { type: "session.next.shell.ended",
  properties: { timestamp, sessionID, callID, output } };               // output: never persist
```

(The `v2/effect/plugin` subpath's `define` is an Effect-based plugin
API, not the server plugin API — a red herring for the redesign.)

## 3. Acceptance verdict (this card)

| Item | Result |
|---|---|
| `debug config` (non-`--pure`) ≤30 s + `"plugin"` lists RunScope | PASS warm (2–3 s, runs 4/7b/9/10/14); FAIL cold first load (R2 stall, 300 s observed) |
| `serve` reaches listening | PASS warm (runs 11/12/13, ports 4101–4103) |
| plugin module top-level log appears (import evidence) — REAL plugin | **FAIL** (runs 12/13/14; R3). Shape-valid probes import fine |
| `npm run typecheck` | PASS (exit 0) |
| `npm test` | PASS — 432/432 (424 baseline + 8 new) |
| `npm run build` | PASS (exit 0) |
| install declares / uninstall removes declaration | PASS (tests) |

## 4. Redesign brief (follow-up card, not this one)

Target shape: `export default { id: "runscope", server: async
(input, options) => ({ event: async ({ event }) => { … } }) }` — no
SDK value import needed. Filter `event.type ===
"session.next.shell.started"`; ignore `shell.ended` (one shell → one
event; `ended` carries `output`, never persist). Feed the adapter
(`createOpencodeShellHookHandler`) with `command` from the event;
`cwd` is unavailable on 1.19.6.

Decisions the redesign card must take (do NOT guess them here):
1. **cwd is absent** from `shell.started`. Events would be cwd-null
   (analyzer: UNRESOLVED, no findings) unless cwd is recovered
   elsewhere — e.g. `tool.execute.before` `output.args` for the bash
   tool may carry a workdir (UNVERIFIED). A cwd-less OpenCode event
   is nearly useless for a path-continuity diagnoser.
2. **`shell.started` carries a REAL `sessionID`**. Using it would
   overturn the frozen T009 design (`session_id` always null,
   workspace-level only; adapter deliberately ignores session fields).
   Needs a reviewed decision, not a silent change.
3. **workspaceId source on 1.19.6**: `PluginInput` has `{ client,
   project, directory, worktree, … }` — no `workspaceID`. Options
   arrive via the `[spec, options]` tuple form of `plugin`.
4. **Live verification of hook firing needs a model call**
   (`opencode run` / a prompt that runs a shell) — forbidden in this
   task; the follow-up must budget it.
5. Alternative: upgrade OpenCode to a version whose SDK provides the
   documented `Plugin.define` API — verify first (npm
   `@opencode/plugin@2.4.3` is a separate package line; do not assume
   it matches 1.19.6's loader).
6. Installer warming (run one `debug config` at install time so the
   first-load install cost is paid then) is a separate product
   decision (slow, networked, needs the opencode binary present) —
   not implemented here.

## 5. What this card did fix (for the merger)

- `install opencode` now writes the `plugin` declaration
  (`./.opencode/plugins/runscope`, string entry) into
  `opencode.json(c)`: create-if-missing, merge-never-overwrite,
  backup-before-modify (reuses `backupFile`), fail-closed on
  unparseable config. Header docs + CLI prompts corrected to the
  verified form.
- `uninstall` removes the declaration via the new standalone helper
  `removeOpencodePluginDeclaration()` (coupled to plugin-file
  removal, so FIX-04's content guard will cover both). `rm(pluginPath)`
  untouched.
- The declaration itself is proven correct: shape-valid probes
  resolve + import through it on warm loads.
