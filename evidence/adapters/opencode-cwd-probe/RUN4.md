# P035 FIX-R2-01 — OpenCode cwd bounded probe, run 4 (quota recovered, agent loop ran)

- **Task:** FIX-R2-01 (R2 P1-R1-02; R2 verdict §3.5 approved probe)
- **Date:** 2026-12-01, 02:12:49–02:13:04 UTC (~15 s)
- **Status: PROBE COMPLETE — decisive negative result.** The free quota had
  recovered and the agent loop ran a real shell call. The result answers
  the verdict questions, and the answer is not what the proposed recovery
  assumed: the bash payload carries no `workdir`, and
  `session.next.shell.started` is never emitted for a real agent-loop bash
  call, so the current adapter records nothing at all.
- **Base:** main `5f0d924` (rc3 merged). No product code changed. No paid
  model, no OpenCode Go, no key anywhere.

## 1. The run (one bounded probe, as approved)

Command (R2 verdict §3.5, verbatim; `<proj>` =
`evidence/adapters/opencode-cwd-probe/proj/`):

```text
RUNSCOPE_STORE_DIR="$PWD/proj/runscope-store" timeout 150 opencode run \
  -m opencode/hy4-flash-free --dir "$PWD/proj" --auto "run pwd" < /dev/null
```

- OpenCode 1.19.6 (`~/.npm-global/bin/opencode`), Node v24.22.1.
- Exit **0** in ~15 s. Stdout: plugins loaded, `> build · hy4-flash-free`,
  `$ pwd`, `/home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-cwd-probe/proj`
  (twice: command echo + result). Log `fix-r2-01-run4.log`.
- Server run `94cbc0c7`, session `ses_dd09f9fe2ffehQARnLJfyIXwCS`
  (slug `quick-star`). Server log excerpt (34 lines):
  `evidence/test-logs/fix-r2-01-opencode-run4-serverlog.txt`.
- **Quota: RECOVERED.** Zero `Free usage limit reached` in this run's
  server log (grep count 0). The model answered on the first stream
  (`stream providerID=opencode modelID=hy4-flash-free`, 02:12:56Z), the
  bash permission was evaluated `allow` (02:13:01Z), the command executed
  and completed with exit 0.

## 2. What was captured (99 server events + 2 hook firings)

Capture plugin + RunScope plugin both loaded (run log). New top-level
captures moved to `proj/probe-capture/run4/` (run1–run3 untouched):

| File | Lines | SHA-256 |
|---|---|---|
| `run4/probe-events.jsonl` | 99 | `f11193ecce65319ceb76ac092fd78c9914fb52e53e34f83c24f656fbc50ffebd` |
| `run4/probe-toolexec.jsonl` | 2 | `91ec0eca71033aab8c1f8372a5e48072f6d2cfb525ce4b3fedd2dd2488ceaff9` |
| `run4/probe-meta.jsonl` | 1 | `43a7d0d0e335ebf2d31c0c218c66813b1400e479ed082f8264bd5d5796076d97` |
| `fix-r2-01-run4.log` | — | `09829f83919b28bfbb0d035fa6d168195b28468d991c1096fa31f4ad4ee78524` |
| `test-logs/fix-r2-01-opencode-run4-serverlog.txt` | 34 | `64dfda3ce65bdfcd42dd0edccd66501a05bb305d1c5c201957d077ed4fc5f5a7` |

Event histogram (99 lines): `plugin.added` 45, `message.part.updated` 16,
`message.updated` 9, `message.part.delta` 9, `session.status` 6,
`session.updated` 5, `session.diff` 2, `catalog.updated` 2,
`session.created` 1, `reference.updated` 1, `integration.updated` 1,
`project.directories.updated` 1, `session.idle` 1.

## 3. The eight §3.5 items

### 3.1 tool.execute.before raw event structure — OBSERVED

`probe-toolexec.jsonl` line 1 (2026-12-01T02:13:00.826Z):

```json
{"ts": "2026-12-01T02:13:00.826Z", "kind": "tool-execute-before",
 "input": {"tool": "bash", "sessionID": "ses_dd09f9fe2ffehQARnLJfyIXwCS",
           "callID": "chatcmpl-tool-b16bced6da581ad2"},
 "output": {"args": {"command": "pwd"}}}
```

`tool.execute.after` also fired once, same callID
(02:13:01.133Z), `args: {"command": "pwd"}`, `outputTitle: "pwd"`,
`outputLength: 87`.

### 3.2 shell.started raw event structure — DOES NOT EXIST

`session.next.shell.started`: **0 occurrences** in 99 captured events.
`shell.ended`: **0**. The string `shell` appears **0 times** anywhere in
`probe-events.jsonl`. The event type the current adapter listens for is
never emitted for a real agent-loop bash call on OpenCode 1.19.6.
Two independent listeners agree: the probe plugin's `event` hook saw no
shell event, and the RunScope plugin recorded nothing (see §3.6).

### 3.3 callID relation — half a join exists

The callID `chatcmpl-tool-b16bced6da581ad2` is the same in
`tool.execute.before`, `tool.execute.after`, and five
`message.part.updated` entries for the same bash call (pending →
running → completed, lines 70–74 of the capture). So callID **does** join
the tool hooks to the message parts. But it does **not** join to
`shell.started`, because that event never appears — the join the verdict
hypothesised (tool.execute.before ↔ shell.started via callID) has only
one side.

### 3.4 workdir real value — NONE EXISTS

The string `workdir` appears **0 times** in both capture files
(99 events + 2 hook entries). The bash payload is exactly
`{"command": "pwd"}` in every representation: `tool.execute.before`
args, `tool.execute.after` args, and `message.part.updated`
`state.input` (pending state has input `{}`, running/completed have
input `{"command": "pwd"}`).

Supporting check (not a live observation): the OpenCode 1.19.6 binary
does contain `workdir` text — the bash tool's system-prompt section
says "Use the `workdir` parameter if you need to run a command in a
different directory", with examples such as `Use workdir="/foo/bar"
with command: pytest tests`. So the tool vocabulary *has* an optional
`workdir` parameter the model may use when it wants a non-default
directory. That sharpens rather than softens the finding: when the
command runs in the default directory — the overwhelmingly common case,
and this run — the model emits no `workdir` at all, and the default
directory itself is never stated in any payload. Payload-based cwd
recovery would therefore be missing exactly when it matters most, and
could never report the default directory.

The only directory string in the whole capture set is the `pwd`
*output* (`/home/hatch/.../proj`), which is command stdout, not
execution metadata — for any other command there would be no such
signal. (The server log's internal `tracking` lines do record
`cwd=.../proj`, but that is server-side only, not visible to plugins
through events or hooks.)

### 3.5 Dedup result for the same call — no duplicates, nothing to dedup against

Exactly one `tool.execute.before` and one `tool.execute.after` fired
for the single call. The five `message.part.updated` entries are state
transitions of the same part (`prt_22f607701001gcT7fK2tpfF75S`),
not duplicate executions. No duplicate tool execution occurred. The
dual-hook double-count question is moot: there is no second event
stream to deduplicate against, because `shell.started` never fires.

### 3.6 Final JSONL event count (RunScope store) — 0

`proj/runscope-store/` stayed **empty**. The current adapter listens
only for `session.next.shell.started`, which never fired, so a real
agent-loop shell call produced **zero** RunScope events. This is not a
harness failure: the same plugin + store path produced exactly 1 event
for a synthetic `shell.started` in the FIX-R1-01 clean-project test,
so the store path works — the trigger event simply never arrives in
practice.

### 3.7 Final cwd — null (adapter has nothing to derive it from)

Store empty, no event carries a directory. The actual execution
directory was `.../proj` (proven by the `pwd` output and the server
`tracking` log), but no plugin-visible event states it.

### 3.8 Findings (the product consequence)

1. The proposed recovery — read `workdir` from the bash payload in
   `tool.execute.before` — does not work as a general mechanism: the
   observed real payload has no `workdir` field, and the field is
   optional and only present when the model wants a non-default
   directory. The default directory is never in any payload.
2. The current adapter's sole trigger, `session.next.shell.started`,
   is not emitted for real agent-loop bash calls on OpenCode 1.19.6.
   The adapter therefore records **nothing** for OpenCode shell
   activity — not even a timeline. The R2 draft's "timeline-only"
   fallback is not available either: a timeline needs at least time +
   command + cwd, and cwd is absent from every event.
3. FIX-R2-02 (correlation verification) **cannot proceed as designed**:
   there is no `shell.started` event to correlate `tool.execute.before`
   against. The correlation question is answered by absence, not by a
   second run.
4. The evidentiary precondition for FIX-R2-03 is now met: this probe
   proves, from a real agent-loop call, that the two event sources the
   recovery depended on cannot supply cwd — the payload has no workdir
   in the common case, and `shell.started` never fires. Whether to
   formally remove OpenCode path-diagnostic support from scope and
   revise the frozen spec is a product decision for the main chat; this
   file supplies the evidence, it does not make the decision.

## 4. Scope and limits of this result

- One real call (`pwd`), one model (`opencode/hy4-flash-free`),
  OpenCode 1.19.6, this account, 2026-12-01. The payload-shape finding
  (args schema) is structural — the model emits the tool's input, and
  the input had no workdir — but a repeat on another model was not run
  (the verdict approved one bounded probe; a second model would be
  optional confirmation, and the `shell.started` absence is
  corroborated by two independent listeners plus FIX-R1-02 run 3).
- The capture files live inside the probe project directory, so the
  agent loop saw them as session diffs in its own summary (capture
  line 84). Harmless for this probe; future probes could point the
  capture dir outside the project.
- The `message.part.updated` completed entry carries the bash output
  and `metadata.exit: 0` — output text is captured by the event hook
  as part of the full event JSON, as in runs 1–3; the probe plugin
  never persists command output from `tool.execute.after` beyond title
  + length (see PROBE.md §2).

## 5. What was NOT done (deliberately)

- No adapter or product code changed; no vendor bundle recopied;
  `release/`, `SHA256SUMS`, `RELEASE_MANIFEST.json` untouched.
- No second probe run, no second model tried: the verdict approved one
  bounded probe and the first run answered it. No repeated long probes.
- No paid model called, no OpenCode Go bought, no key in any config,
  environment variable, log or chat. The WorkBuddy proxy was not used
  for OpenCode (only for this coordinator's own model calls, if any).
- No `opencode run` left running: the probe exited 0 by itself in ~15 s.
