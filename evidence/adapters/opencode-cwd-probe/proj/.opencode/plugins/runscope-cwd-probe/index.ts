/**
 * P035 FIX-R1-02 — cwd probe plugin (NOT a product plugin, test tooling only).
 *
 * Purpose: capture, on a REAL OpenCode 1.19.6 process, the raw payloads of
 *   - every server `event` (esp. `session.next.shell.started` / `.ended`), and
 *   - `tool.execute.before` / `tool.execute.after` for every tool call,
 * so the R1-02 questions can be answered from real payloads, not statics:
 *   1. does a live bash `tool.execute.before` payload carry `workdir`?
 *   2. can its `callID` be reliably joined to `session.next.shell.started`?
 *   3. does one real shell call yield exactly one RunScope event (no double-count)?
 *   4. ordering changes / missing workdir / duplicate events.
 *
 * Shape: 1.19.6 PluginModule (`export default { id, server: async … }`),
 * no SDK value import (none exists at runtime on 1.19.6). Hooks used are
 * the documented `Hooks` keys in `@opencode-ai/plugin@1.19.6`
 * `dist/index.d.ts`:
 *   - `event?: (input: { event: Event }) => Promise<void>`
 *   - `"tool.execute.before"?: (input: { tool, sessionID, callID },
 *     output: { args: any }) => Promise<void>`
 *   - `"tool.execute.after"?: (input: { tool, sessionID, callID, args },
 *     output: { title, output, metadata }) => Promise<void>`
 *
 * What it writes: JSONL lines under `<project>/probe-capture/`:
 *   - `probe-events.jsonl` — every server event, full JSON (our own
 *     synthetic commands only; the probe prompt runs `pwd` / `ls` /
 *     `cd sub && pwd` and nothing else, so no user data is involved).
 *     Lines are capped at 128 KiB (a truncation marker is written
 *     instead of a partial line) so a chatty model cannot blow up the
 *     capture; `shell.started` / `shell.ended` events are small and
 *     are never truncated.
 *   - `probe-toolexec.jsonl` — every `tool.execute.before` (full
 *     `{input, output}` incl. raw `args`) and `tool.execute.after`
 *     (input + output title + output length only; command output
 *     text is NOT persisted).
 *   - `probe-meta.jsonl` — one line written at `server()` time with
 *     the project directory and start time.
 * The plugin NEVER mutates its input/output, never assigns to any
 * field, never touches approval/sandbox/permissions, and never throws
 * (logging failures are swallowed with a console.warn so a failing
 * observer can never fail the shell it observes).
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const MAX_LINE_BYTES = 128 * 1024;

function safeLine(record: unknown): string {
  let line: string;
  try {
    line = JSON.stringify(record) ?? "null";
  } catch {
    line = JSON.stringify({
      ts: new Date().toISOString(),
      kind: "unserializable",
    });
  }
  if (line.length > MAX_LINE_BYTES) {
    return JSON.stringify({
      ts: new Date().toISOString(),
      kind: "truncated",
      originalKind: (record as { kind?: unknown } | null)?.kind ?? null,
      originalBytes: line.length,
      head: line.slice(0, 1024),
    });
  }
  return line;
}

export default {
  id: "runscope-cwd-probe",
  server: async (
    input: { directory: string },
    _options?: Record<string, unknown>,
  ): Promise<{
    event: (input: { event: unknown }) => Promise<void>;
    "tool.execute.before": (
      input: unknown,
      output: unknown,
    ) => Promise<void>;
    "tool.execute.after": (
      input: unknown,
      output: unknown,
    ) => Promise<void>;
  }> => {
    const captureDir = join(input.directory, "probe-capture");
    mkdirSync(captureDir, { recursive: true });
    const eventsFile = join(captureDir, "probe-events.jsonl");
    const toolExecFile = join(captureDir, "probe-toolexec.jsonl");
    const write = (file: string, record: unknown): void => {
      try {
        appendFileSync(file, safeLine(record) + "\n", "utf8");
      } catch (err) {
        console.warn(
          "[runscope-cwd-probe] capture write failed:",
          err instanceof Error ? err.message : String(err),
        );
      }
    };
    write(join(captureDir, "probe-meta.jsonl"), {
      ts: new Date().toISOString(),
      kind: "probe-meta",
      plugin: "runscope-cwd-probe",
      directory: input.directory,
    });
    console.log("[runscope-cwd-probe] probe plugin loaded, capture dir:", captureDir);
    return {
      event: async ({ event }: { event: unknown }): Promise<void> => {
        write(eventsFile, {
          ts: new Date().toISOString(),
          kind: "server-event",
          event,
        });
      },
      "tool.execute.before": async (
        hookInput: unknown,
        hookOutput: unknown,
      ): Promise<void> => {
        write(toolExecFile, {
          ts: new Date().toISOString(),
          kind: "tool-execute-before",
          input: hookInput,
          output: hookOutput,
        });
      },
      "tool.execute.after": async (
        hookInput: unknown,
        hookOutput: unknown,
      ): Promise<void> => {
        const out =
          typeof hookOutput === "object" && hookOutput !== null
            ? (hookOutput as Record<string, unknown>)
            : {};
        write(toolExecFile, {
          ts: new Date().toISOString(),
          kind: "tool-execute-after",
          input: hookInput,
          outputTitle: typeof out["title"] === "string" ? out["title"] : null,
          outputLength:
            typeof out["output"] === "string"
              ? (out["output"] as string).length
              : null,
        });
      },
    };
  },
};
