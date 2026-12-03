#!/usr/bin/env node
// P035-T001 spike ONLY — read-only Codex hook observer.
// Reads one hook event JSON object on stdin, extracts ONLY the fields
// RunScope needs (session_id, tool_use_id, cwd, tool_name, hook_event_name),
// and appends one JSON line to RUNSCOPE_SPIKE_LOG.
// The raw command is NEVER stored: only its SHA-256 is recorded, so the
// pre/post pair can be checked for rewrite without persisting command text.
// tool_response is never stored: only a boolean "present" flag is recorded.
// Exit 0 with no stdout = success; Codex continues the tool call unchanged.
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";

const logPath = process.env.RUNSCOPE_SPIKE_LOG || "/tmp/p035-spike/logs/hook-events.jsonl";
const started = process.hrtime.bigint();

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { input += chunk; });
process.stdin.on("end", () => {
  let event = null;
  let parseError = null;
  try {
    event = JSON.parse(input);
  } catch (e) {
    parseError = String(e && e.message ? e.message : e);
  }
  const record = {
    spike: "p035-t001",
    hook_event_name: event?.hook_event_name ?? null,
    session_id: typeof event?.session_id === "string" ? event.session_id : null,
    tool_use_id: typeof event?.tool_use_id === "string" ? event.tool_use_id : null,
    tool_name: typeof event?.tool_name === "string" ? event.tool_name : null,
    cwd: typeof event?.cwd === "string" ? event.cwd : null,
    // SHA-256 of the synthetic command only; never the command text itself.
    command_sha256: null,
    tool_response_present: false,
    parse_error: parseError,
    hook_duration_ms: Number(process.hrtime.bigint() - started) / 1e6,
  };
  const cmd = event?.tool_input?.command;
  if (typeof cmd === "string") {
    record.command_sha256 = createHash("sha256").update(cmd, "utf8").digest("hex");
  }
  if (event && "tool_response" in event) {
    record.tool_response_present = event.tool_response !== undefined && event.tool_response !== null;
  }
  appendFileSync(logPath, JSON.stringify(record) + "\n", "utf8");
  // No stdout: exit 0, silent success. No blocking, no rewrite, no context.
});
