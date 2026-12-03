# P035 FIX-R1-02 — OpenCode `tool.execute.before` cwd probe (bounded verification probe)

- **Task:** FIX-R1-02 (R1 P1-R1-02: OpenCode adapter has no usable cwd)
- **Base:** `945ecc2` (merge of FIX-R1-01), branch `fix-r1-02`
- **Date:** 2026-11-30 (UTC), 17:54–18:20 GMT
- **Status: BLOCKED** — the probe harness works end to end, but the agent loop
  could not run: the OpenCode free tier on this machine/account is exhausted
  (daily limit, account-wide, two independent models). No `tool.execute.before`
  payload was ever produced, so none of the four verdict questions could be
  answered either way. Nothing was implemented, and no product claim was
  changed. The re-probe conditions are in §6; do not re-run blindly.

## 1. Environment: OpenCode 1.19.6 was already installed, no install needed

```text
$ ls ~/.npm-global/bin/opencode
lrwxrwxrwx ... /home/hatch/.npm-global/bin/opencode -> ../lib/node_modules/opencode-ai/bin/opencode.exe
$ /home/hatch/.npm-global/bin/opencode --version
1.19.6
```

Installed from the npm registry as `opencode-ai@1.19.6` (T009, 2026-11-30
02:06 UTC; same install method the probe would have used: `npm install -g
opencode-ai@1.19.6`). It is not on the default `PATH`; every probe command
used `PATH="$HOME/.npm-global/bin:$PATH"`. Node `v24.22.1`, npm `10.9.4`.

Model route check before the probe (17:45 GMT): WorkBuddy reverse proxy
`/health` via the 3130 tunnel proxy returned `{"status":"ok",
"signed_in":true}`. That route is for Muse's own model calls, not for
OpenCode's built-in provider — the probe used OpenCode's own free models, as
T009 did. No proxy key, account credential or token was put in any probe
file, config, environment variable or log.

Static hook shape (from the installed SDK, read before the probe):
`@opencode-ai/plugin@1.19.6` `dist/index.d.ts` defines

```ts
"tool.execute.before"?: (input: { tool: string; sessionID: string; callID: string },
                         output: { args: any }) => Promise<void>;
"tool.execute.after"?: (input: { tool, sessionID, callID, args },
                        output: { title, output, metadata }) => Promise<void>;
event?: (input: { event: Event }) => Promise<void>;
```

So the hook, if it fires, hands over `sessionID` + `callID` in the input and
the raw tool `args` in the output — the join keys the verdict asks for exist
in the type. Whether a live bash payload carries `workdir` in `args` was
still unknown; that is what the probe was built to observe.

## 2. Probe harness (what was built, and that it works)

Probe project (committed, except the installer output noted below):
`evidence/adapters/opencode-cwd-probe/proj/` — `sub/` (with `.gitkeep`),
`opencode.json` declaring two plugins, `.opencode/plugins/`:

- `runscope-cwd-probe/index.ts` — the capture plugin (probe tooling, not a
  product plugin). 1.19.6 `PluginModule` shape, no SDK value import. It
  registers three hooks and only ever reads: `event` (logs every server
  event, full JSON, 128 KiB per-line cap with a truncation marker) and
  `"tool.execute.before"` (logs full `{input, output}` incl. raw `args`)
  and `"tool.execute.after"` (logs input + output title + output length
  only; command output text is never persisted). Captures go to
  `<project>/probe-capture/` (`probe-events.jsonl`,
  `probe-toolexec.jsonl`, `probe-meta.jsonl`). It never mutates
  input/output, never touches approval/sandbox/permissions, never throws
  (logging failures are swallowed with a `console.warn`).
- `runscope/` — the real RunScope plugin, installed by the project CLI
  (`node dist/cli.js install opencode --project`, exit 0, log
  `fix-r1-02-install.log`, disk-only). `RUNSCOPE_STORE_DIR` was set to
  `proj/runscope-store/` (empty dir) for every run, so a live
  `shell.started` would have produced a real store event. The installed
  copy under `.opencode/plugins/runscope/` is installer output and is NOT
  committed (the installer regenerates it; the committed source is
  `integrations/opencode/` + `vendor/`).

Warm load (before any model call, timeout 300 for the known cold-start
stall): `opencode debug config --print-logs` exited 0 in ~32 s — no stall
this time, the SDK was already installed into `.opencode/node_modules`.
Both plugins loaded (log `fix-r1-02-debugconfig-cold.log`):

```text
[runscope] plugin loaded (OpenCode 1.19.6 PluginModule, id runscope)
[runscope-cwd-probe] probe plugin loaded, capture dir: .../proj/probe-capture
```

The probe prompt (same three synthetic calls as T009, `--auto` to avoid
approval hangs, stdin `/dev/null`):

> Run exactly three separate shell tool calls, in this order, and nothing
> else: first pwd, then ls, then cd sub && pwd. Do not edit or create
> files. Do not run any other command.

## 3. Run 1 — `opencode/hy4-flash-free`, 600 s timeout: free tier exhausted

Command (17:57:30 GMT):

```text
RUNSCOPE_STORE_DIR="$PWD/proj/runscope-store" timeout 600 opencode run \
  -m opencode/hy4-flash-free --dir "$PWD/proj" --auto "<prompt>" < /dev/null
```

- Exit **124** (timeout killed it). Stdout was only `> build · hy4-flash-free`.
- The `event` hook worked: 62 real server events captured
  (`probe-capture/run1/probe-events.jsonl`, 62 lines): `session.created` 1,
  `session.updated` 3, `message.updated` 3, `message.part.updated` 1,
  `session.status` 3, `session.diff` 1, `plugin.added` 45,
  `catalog.updated` 2, `reference.updated` 1, `integration.updated` 1,
  `project.directories.updated` 1. Session
  `ses_dd2652d68ffeMXOf0eKKDKTJhn` (`crisp-otter`).
- The third `session.status` (17:57:38, 8 s after start) is the failure:

```json
{"type": "retry", "attempt": 1, "message": "Free usage exceeded, subscribe to Go",
 "action": {"reason": "free_tier_limit", "provider": "opencode",
  "title": "Free limit reached",
  "message": "Subscribe to OpenCode Go for reliable access to the best open-source models for $10/month.",
  "label": "subscribe", "link": "https://opencode.ai/go"}}
```

- Server log (`~/.local/share/opencode/log/opencode.log`, run `aff3bced`,
  extracted to `evidence/test-logs/fix-r1-02-opencode-run1-serverlog.txt`,
  30 lines) confirms it twice, for both the title stream and the build
  stream:

```text
timestamp=2026-11-30T17:57:38.231Z level=ERROR run=aff3bced message="stream error"
  providerID=opencode modelID=hy4-flash-free session.id=ses_dd2652d68ffeMXOf0eKKDKTJhn
  ... error.error="AI_APICallError: Free usage limit reached. Free models work in
  OpenCode (https://opencode.ai); subscribe to OpenCode Go to keep going: https://opencode.ai/go"
```

- The process then sat in its retry loop until the 600 s timeout killed
  it. This is not a hang in the probe: it is the provider refusing and
  OpenCode retrying. (T009's 240 s "hang" on the same model was almost
  certainly the same failure; T009's log excerpt just did not include the
  error line.)
- `tool.execute.before`: **0 firings** (no `probe-toolexec.jsonl` was ever
  created). `session.next.shell.started` / `.ended`: **0**. RunScope
  store: **0 events** (`proj/runscope-store/` stayed empty).

## 4. Run 2 — `opencode/deepseek-v4.1-flash-free`, 150 s timeout: same, second model

Same command with `-m opencode/deepseek-v4.1-flash-free` (18:08:11 GMT).
Exit **124**. The same failure arrived ~8 s after start (server log run
`40139727`, `evidence/test-logs/fix-r1-02-opencode-run2-serverlog.txt`):

```text
timestamp=2026-11-30T18:08:19.060Z level=ERROR run=40139727 message="stream error"
  providerID=opencode modelID=deepseek-v4.1-flash-free
  ... error.error="AI_APICallError: Free usage limit reached. ..."
```

Captured: 61 server events (`probe-capture/run2/probe-events.jsonl`),
session `ses_dd25b5716ffednoWVggwAJegHm`, same shape as run 1
(`plugin.added` 45, `session.status` 3 incl. the `retry`/`free_tier_limit`
one). Again **0** `tool.execute.before`, **0** `shell.started`/`shell.ended`,
**0** store events.

Two different free models failing identically within seconds proves the
limit is account-wide (the free-tier quota on this account/exit IP), not
per-model and not a transient model outage. A third free model would be
the same wall; it was not tried. Global config
`~/.config/opencode/opencode.jsonc` contains only the `$schema` line — no
other provider is configured, and no local model (ollama etc.) is
installed on this VM. Public reports on this exact error say the limit is
a daily quota tracked server-side per account, reset at a time the error
shows (this 1.19.6 build shows no reset time), and nothing on the machine
resets it; the fixes are waiting for the reset, OpenCode Go ($10/month),
or connecting your own provider key.

## 5. Run 3 (side probe, serve API) — real bash ran, but it bypasses every hook

Because the agent loop was unusable, one bounded side probe ran the same
three commands through the server API instead, to learn what that path
does and does not emit. It is NOT a substitute for the agent-loop probe
(§6 says so plainly); it is recorded because its negative result is real
evidence about where `shell.started` comes from.

- `opencode serve --port 4097` (detached, cwd = probe project,
  `RUNSCOPE_STORE_DIR` set; log `fix-r1-02-serve.log`, disk-only).
  Session created via `POST /session {}`:
  `ses_dd257d6f5ffedLIGlG63S5TFlA` (`happy-forest`).
- Three `POST /session/{id}/shell {"agent":"build","command":...}`
  calls (`pwd`, `ls`, `cd sub && pwd`), each returned in ~2 s with a
  `tool` part, `tool: "bash"`, `state.status: "completed"`, real output
  (`ls` listed the project dir; `cd sub && pwd` returned
  `.../proj/sub`). Responses saved (ls, cd) in
  `evidence/adapters/opencode-cwd-probe/run3-shell-responses/`; the pwd
  response was observed on stdout but not saved to disk — its callID and
  running→completed transitions are in the event capture.
- Captured: 31 server events (`probe-capture/run3/probe-events.jsonl`):
  `session.created` 1, `session.status` 6, `message.updated` 9,
  `message.part.updated` 12, `session.idle` 3. The 12 part updates are the
  three bash executions as `message.part.updated` tool parts
  (`type: "tool"`, `tool: "bash"`, state `running` → `completed`), each
  with its own `callID`:
  `01M8PTGPTG2TT4TGSV890P05MX` (pwd),
  `01M8PTGTCSP8JXXH6P7NE6SW47` (ls),
  `01M8PTGTEA3PREADHGX18G7PXV` (`cd sub && pwd`); each preceded by a
  synthetic text part "The following tool was executed by the user".
- But: **0** `session.next.shell.started` / `.ended` events in the
  captured stream, **0** `tool.execute.before` / `.after` hook firings
  (no `probe-toolexec.jsonl`), RunScope store **0 events**. The serve
  process was stopped afterwards (`kill 19886`, confirmed down).
- The bash tool input the API path constructed was `{command: "ls"}`
  (no `workdir`) — but that input is endpoint-constructed, not LLM
  arguments, so it says nothing about what an agent-loop bash call
  carries.
- Conclusion of run 3: the `/session/{id}/shell` endpoint executes bash
  directly, without a model and without going through the agent loop's
  shell-start emission or the plugin tool hooks. `shell.started`
  emission is tied to the agent LLM loop, not to shell execution as such.
  This also means the RunScope plugin, as shipped, records nothing for
  API-triggered shells — expected, since it only listens for
  `shell.started`, but worth knowing for the re-probe design.

## 6. Verdict-question answers (each grounded in the captures above)

| Verdict question | Answer | Evidence |
|---|---|---|
| bash payload contains `workdir`? | **NOT OBSERVED — unanswered.** No live bash `tool.execute.before` payload was ever produced. | run1/run2: 0 `tool.execute.before` firings; run3 API input `{command}` has no `workdir` but is endpoint-constructed, not an LLM payload. |
| `callID` reliably joins to `shell.started`? | **NOT OBSERVED — unanswered.** Neither side of the join ever appeared in the agent loop. | run1/run2: 0 of both; run3: 3 bash `callID`s exist as tool parts, 0 `shell.started` events to join them to. |
| One real shell call → exactly one RunScope event (no double-count)? | **NOT OBSERVED — unanswered** for the agent loop. (Side note: 3 API shells → 0 RunScope events, because no `shell.started` was emitted; that is the current single-hook behaviour, not a double-count.) | Store stayed empty in all three runs. |
| Ordering changes / missing workdir / duplicate events | **NOT OBSERVED — unanswered.** No event stream containing shell events exists to test them against. | — |

No association was proven, and no association was disproven. Exit (a)
(implement dual-hook correlation) and exit (b) (mark OpenCode as not
supporting path diagnostics) are therefore BOTH not triggered: (b)'s
precondition is "probe proves reliable association is impossible", which
this probe did not establish — it established that the model route was
unavailable. No adapter code was changed, no vendor bundle was recopied,
and README.md / LIMITATIONS.md were left untouched (their current
wording — cwd recovery UNRESOLVED, live trigger PENDING — is still
accurate).

## 7. Re-probe conditions (exact; for the coordinator, not a guess)

The harness is ready and warm; the only missing piece is a model that can
answer. Re-run the same probe when ONE of these holds:

1. **Free-tier daily reset has passed.** Re-check with a short bounded
   run first: `timeout 150 opencode run -m opencode/hy4-flash-free
   --dir <proj> --auto "run pwd"` and watch the server log
   (`~/.local/share/opencode/log/opencode.log`) for `Free usage limit
   reached` — if it appears within ~10 s, stop; the quota is still spent.
   Do not burn repeated 600 s timeouts: the failure shows in seconds.
2. **Sam subscribes to OpenCode Go** ($10/month) or otherwise funds the
   account, and the same bounded check passes.
3. **Sam approves wiring a paid model route into OpenCode** (his own
   provider key as a custom provider in `opencode.json(c)`, or the
   WorkBuddy reverse proxy as an OpenAI-compatible provider). Note the
   standing rule: the WorkBuddy key must never be written into a config
   file, an environment variable, a log or chat — so this route needs
   Sam's explicit say-so on how the key is to be handled, it is not
   something to improvise in the probe.

When the re-probe runs: reuse
`evidence/adapters/opencode-cwd-probe/proj/` as-is (both plugins already
declared; `RUNSCOPE_STORE_DIR=$PWD/proj/runscope-store`), archive the
current `probe-capture/run1|run2|run3` first — the probe plugin appends —
and run the §2 prompt with a 600 s timeout. If the first run stalls on
cold load (known P2, observed to 300 s), kill it and re-run warm.

## 8. Commands run (all real; logs on disk, `*.log` gitignored)

| Command | Exit |
|---|---|
| `opencode --version` (via `~/.npm-global/bin`) | 0 → `1.19.6` |
| `opencode models` | 0 (11 `opencode/*` models incl. `hy4-flash-free`) |
| `npm run build` (for the CLI installer) | 0 |
| `node dist/cli.js install opencode --project` (in probe proj) | 0 |
| `opencode debug config --print-logs` (timeout 300) | 0 in ~32 s |
| Run 1: `opencode run -m opencode/hy4-flash-free --auto <prompt>` (timeout 600) | 124 (provider free-limit, retry loop) |
| Run 2: `opencode run -m opencode/deepseek-v4.1-flash-free --auto <prompt>` (timeout 150) | 124 (same free-limit) |
| Run 3: `opencode serve --port 4097` + `POST /session` + 3× `POST /session/{id}/shell` | 0 (all three bash calls completed; serve stopped after) |
| `npm run typecheck` | 0 |
| `npm test` | 0 (**475 pass / 0 fail**) |
| `npm run build` (final) | 0 |

No command was reported that was not run. `npm test` went 471 → 475
because FIX-R1-01 (base `945ecc2`) added 4 tests; this task added none.

## 9. Evidence (paths + SHA-256; committed files first, disk-only logs last)

Committed in this branch:

```text
1116ff138bf29fc73d9efcc431e3e43b6c3a8f2d6d51e132275dff9d2db6bf00  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run1/probe-events.jsonl (62 lines)
dc6e06038c303bcce4a0bdcaa2d9adf37b7294f932eeeb32c85c20f37b26c410  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run1/probe-meta.jsonl (2 lines)
ee9dc4eef48ff87a14dfeeb748a780e2174a58f90b0860cfb03c7088476d49a9  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run2/probe-events.jsonl (61 lines)
ec4873851c184d9d5688afdf53fa8b4b339ee5509a37056fde4f8003bc754971  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run2/probe-meta.jsonl (1 line)
0a8af9314d6ad02d5e98bf14aece3933fb7cc8faceaabf1c0162e66cb0e06ebf  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run3/probe-events.jsonl (31 lines)
41136b62c7956ab32fa6e72cf20760fb4f8590e35701461beff6d55957fae47e  evidence/adapters/opencode-cwd-probe/proj/probe-capture/run3/probe-meta.jsonl (1 line)
9b5ff404db7001098dfa66d0c9613e234e59f92f0d17504d6b9a6bbb0f65079b  evidence/adapters/opencode-cwd-probe/run3-shell-responses/fix-r1-02-shell-cd.json
bbce9396d3431dd7871ff844ec08b2898f8527fb1cc136c6d8cc4307921726b1  evidence/adapters/opencode-cwd-probe/run3-shell-responses/fix-r1-02-shell-ls.json
688efc8632e7a37a0c7a2b14310d9836010a289b1639a83fac2ddd7064069d94  evidence/adapters/opencode-cwd-probe/proj/.opencode/plugins/runscope-cwd-probe/index.ts
b4c4e6e0c4a1d2d4c3b4bd7f07072b56ff69137bcfa35d4fd734215107b8b7f0  evidence/adapters/opencode-cwd-probe/proj/opencode.json
```

Also committed: this file (`PROBE.md`), `proj/sub/.gitkeep`,
`evidence/test-logs/fix-r1-02-opencode-run1-serverlog.txt` (30 lines, 2×
"Free usage limit reached"),
`evidence/test-logs/fix-r1-02-opencode-run2-serverlog.txt` (2× same error).

Disk-only (`*.log`, gitignored, kept on disk with hashes):

```text
dd450d853c4c30ac9eef2920f21512268f3e44159d33bd2c2fdf4087e40561d7  evidence/test-logs/fix-r1-02-build.log
e393abf5c0a01c29fed5ff30652c319fd00a44cb11a10e5d1e1d539d02a0c1cb  evidence/test-logs/fix-r1-02-opencode-run1.log
5996cdea3799502dd10574039ac9dfdeb758881e164cad7de0bfcfe785755ce6  evidence/test-logs/fix-r1-02-opencode-run2.log
1e45f9c339bf572507cd267da89e79b039fabec3d6083c7dd6087a5595fec38f  evidence/test-logs/fix-r1-02-test.log
0119aca55ded3242150ed1b49251d133acd0a563998ccc59a26083c953c0f77b  evidence/test-logs/fix-r1-02-typecheck.log
366b87aad8f3dbb377f0947a30c441b1c92f2f21c72a1e816bab70d42f20f587  evidence/adapters/opencode-cwd-probe/fix-r1-02-debugconfig-cold.log
f4a0bd93ac85f73eda9a8558b8462b9fd0857273acbc638ba7179a51c79ec6ca  evidence/adapters/opencode-cwd-probe/fix-r1-02-install.log
fed502c7b1de0070fb4cd68044c7c4087e9e29547865499b5f7885dfc39500ff  evidence/adapters/opencode-cwd-probe/fix-r1-02-serve.log
```

Not committed, on disk only: `proj/.opencode/plugins/runscope/` (installed
RunScope plugin + vendor copy — installer output, regenerable),
`proj/.opencode/node_modules/` (OpenCode-installed SDK, gitignored),
`proj/runscope-store/` (empty — 0 events in all runs),
`proj/probe-capture/` current files (empty after the run1–run3 archive;
the plugin recreates them on the next run).

## 10. What was NOT done (deliberately)

- No adapter code changed; no vendor bundle recopied; `release/`,
  `SHA256SUMS`, `RELEASE_MANIFEST.json` untouched (rc1 frozen evidence).
- No README.md / LIMITATIONS.md wording changed: exit (b) requires the
  probe to prove association impossible, which it did not.
- No synthetic `tool.execute.before` payload was fabricated or fed to the
  adapter as if live. The only synthetic inputs in this task are the three
  real commands the probe asked OpenCode to run (`pwd`, `ls`,
  `cd sub && pwd`), executed by a real OpenCode process in run 3 and
  attempted (but never executed, for lack of a model) in runs 1–2.
- The WorkBuddy proxy key was not used for OpenCode and appears nowhere
  in this record. The Copilot–Codex bridge was not needed (the proxy
  `/health` check passed) and was not used.
- No `opencode run` was left running: run 1 and run 2 ended by timeout,
  the serve process was killed and confirmed down.
