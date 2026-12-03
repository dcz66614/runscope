/**
 * P035 RunScope — frozen data contracts (T002).
 *
 * Sources: PROJECT_BOOK.md v1.0.0 §7, IMPLEMENTATION_PLAN.md v1.0.0 §3.
 * This file is the single owner of the event / finding / config schemas and
 * of the rule constants. Any later change requires an ADR
 * (docs/adr/ADR-001-*.md) and coordinator approval — never a silent edit.
 *
 * Privacy invariant (PROJECT_BOOK §7.1, §10; PLAN §0.1 rule 5):
 * raw command text, stdout, stderr, environment variables, prompts and
 * transcripts are NEVER part of a persisted type. See
 * FORBIDDEN_PERSISTED_FIELDS below. Adapter *inputs* may transiently carry
 * a command string / env (the upstream hook provides them); adapters must
 * classify in memory and drop them before constructing a RunScopeEvent.
 */

// ---------------------------------------------------------------------------
// Schema identifiers
// ---------------------------------------------------------------------------

export const EVENT_SCHEMA = 'runscope.event/v1' as const;
export const FINDING_SCHEMA = 'runscope.finding/v1' as const;
export const CONFIG_SCHEMA = 'runscope.config/v1' as const;

export type EventSchema = typeof EVENT_SCHEMA;
export type FindingSchema = typeof FINDING_SCHEMA;
export type ConfigSchema = typeof CONFIG_SCHEMA;

// ---------------------------------------------------------------------------
// Enumerations
// ---------------------------------------------------------------------------

/** Which upstream tool produced the call. */
export type Adapter = 'codex' | 'exec';

/**
 * How reliably the event is bound to one agent session.
 * - `exact`: adapter supplied a session id it owns (Codex `session_id`).
 * - `inferred`: session id derived from a documented, deterministic link.
 * - `workspace`: no session id; events are only grouped by workspace.
 * - `unknown`: no session information at all.
 * Session-level findings (PATH_PROBE_LOOP, CD_NOT_PERSISTED) require a
 * reliable session (`exact` or `inferred`); `workspace` / `unknown` events
 * are timeline-only and must never produce a session-level finding.
 */
export type SessionQuality = 'exact' | 'inferred' | 'workspace' | 'unknown';

/** Result of resolving `cwd` to a canonical absolute path. */
export type CwdStatus = 'resolved' | 'missing' | 'denied' | 'invalid';

/** Result of locating the nearest Git worktree root above `cwd`. */
export type RepoRootStatus = 'found' | 'not_git' | 'unavailable' | 'timed_out';

/**
 * In-memory classification of the command. Only the kind/family are
 * persisted — never the raw command text.
 */
export type CommandKind = 'PATH_PROBE' | 'CD_INTENT' | 'OTHER' | 'UNKNOWN';

/**
 * Allowlisted command family (memory classification result).
 * `other` / `unknown` are the only catch-alls; anything not on this list
 * must be classified as one of them, never invented as a new family.
 */
export type CommandFamily =
  | 'pwd'
  | 'ls'
  | 'Get-Location'
  | 'gl'
  | 'dir'
  | 'Get-ChildItem'
  | 'cd'
  | 'Set-Location'
  | 'Push-Location'
  | 'other'
  | 'unknown';

/**
 * Relationship of this event's cwd to the previous event's cwd in the same
 * session (PROJECT_BOOK §3.4). A transition is a fact, not an error.
 */
export type PathTransition =
  | 'SAME_DIR'
  | 'DESCENDANT'
  | 'ANCESTOR'
  | 'SIBLING'
  | 'REPO_SWITCH'
  | 'ANCHOR_RETURN'
  | 'UNRESOLVED';

/** Deterministic rules that may produce a finding. */
export type RuleId =
  | 'PATH_PROBE_LOOP'
  | 'CD_NOT_PERSISTED'
  | 'REPO_SWITCH'
  | 'ANCHOR_RETURN';

export type Severity = 'info' | 'warning';

/** All current findings come from deterministic rules, never from a model. */
export type Confidence = 'deterministic_rule';

// ---------------------------------------------------------------------------
// runscope.event/v1
// ---------------------------------------------------------------------------

export interface RunScopeEvent {
  schema: EventSchema;
  /** RunScope-generated UUID for this record. Required. */
  event_id: string;
  /** UTC ISO-8601 timestamp of the call. */
  timestamp: string;
  adapter: Adapter;
  /** Workspace / project id when the adapter provides one, else null. */
  workspace_id: string | null;
  /**
   * Session id exactly as supplied by the adapter. Never guessed or
   * synthesized from cwd / time / PID. Null when the adapter has none.
   */
  session_id: string | null;
  session_quality: SessionQuality;
  /** Codex `tool_use_id` (or equivalent) when supplied, else null. */
  tool_call_id: string | null;
  /**
   * RunScope-generated unique call id. REQUIRED on every event.
   */
  execution_id: string;
  /**
   * OS PID of the actual shell child process — ONLY when directly observed
   * (the `runscope exec` wrapper's `spawn()` child PID). Hook / plugin-host
   * PIDs must NEVER be written here; when unobserved this is null.
   */
  os_pid: number | null;
  /** Canonical absolute cwd, or null when it could not be resolved. */
  cwd: string | null;
  /** Platform-normalized comparison key for `cwd` (case-folded on Windows). */
  cwd_key: string | null;
  cwd_status: CwdStatus;
  /** Nearest Git worktree root, or null when none / not determinable. */
  repo_root: string | null;
  repo_root_status: RepoRootStatus;
  command_kind: CommandKind;
  command_family: CommandFamily;
  /** Exit code when the adapter can observe it (Post hook / wrapper). */
  exit_code: number | null;
  /** Wall-clock duration in ms when observable, else null. */
  duration_ms: number | null;
  /** Local append sequence number (monotonic per store). */
  sequence: number;
}

// ---------------------------------------------------------------------------
// runscope.finding/v1
// ---------------------------------------------------------------------------

export interface ProbeLoopEvidence {
  probe_count: number;
  window_seconds: number;
  same_cwd: boolean;
}

export interface CdNotPersistedEvidence {
  /** Cwd the `cd` call started from (the base it returned to). */
  base_cwd: string;
  /** Cwd the next call in the same session actually started from. */
  next_cwd: string;
  /** Only recognized literal syntax is ever classified (see RULES). */
  recognized_syntax: true;
}

export interface TransitionEvidence {
  from_cwd: string | null;
  to_cwd: string | null;
  transition: PathTransition;
}

export type FindingEvidence =
  | ProbeLoopEvidence
  | CdNotPersistedEvidence
  | TransitionEvidence;

export interface RunScopeFinding {
  schema: FindingSchema;
  finding_id: string;
  rule_id: RuleId;
  severity: Severity;
  /**
   * Session the finding belongs to. Null only for workspace-level
   * transition facts; PATH_PROBE_LOOP / CD_NOT_PERSISTED always carry a
   * reliable session id (see RULES.reliable_session_required).
   */
  session_id: string | null;
  /** Minimal set of event ids that witness this finding. */
  event_ids: string[];
  /** Cwd the finding is about (null when the cwd itself is unresolved). */
  cwd: string | null;
  evidence: FindingEvidence;
  confidence: Confidence;
  message: string;
}

// ---------------------------------------------------------------------------
// runscope.config/v1
// ---------------------------------------------------------------------------

export interface RunScopeConfig {
  schema: ConfigSchema;
  storage: 'platform-default';
  /** Retention in days; 0 disables pruning (never delete on a schedule). */
  retention_days: number;
  capture: {
    /**
     * Privacy switches. Frozen to `false` at the TYPE level: no code path
     * may construct a config that persists raw command text, output, or
     * environment. (Literal `false`, not `boolean` — deliberate.)
     */
    store_command_text: false;
    store_output: false;
    store_environment: false;
  };
  /**
   * PATH_PROBE_LOOP thresholds. Consumed by the analyzer via
   * `AnalyzerOptions` (the CLI passes them for timeline/report); the
   * frozen RULES values are the defaults (T013 F-08, option (a) —
   * wired in, not informational).
   */
  analysis: {
    probe_loop_min_count: number;
    probe_loop_max_gap_seconds: number;
    probe_loop_consecutive_only: boolean;
  };
  /**
   * Explicitly allowed workspace roots; empty means "no restriction".
   * Multi-root semantics (T013 F-08): only the FIRST root is used,
   * as the session anchor for timeline/report; additional roots are
   * accepted and stored but currently have no effect on analysis.
   */
  workspace_roots: string[];
}

// ---------------------------------------------------------------------------
// Rule constants — the ONLY place these numbers live (PLAN §3.3).
// Adapters, analyzers, CLI and HTML must import from here, never restate.
// ---------------------------------------------------------------------------

export const RULES = {
  PATH_PROBE_LOOP: {
    /** Minimum consecutive probes in the same reliable session. */
    min_consecutive_probes: 3,
    /** Max seconds between first and last probe in the window. */
    max_window_seconds: 90,
    /** All probes must share one cwd_key. */
    same_cwd_key: true,
    /** Only `exact` / `inferred` sessions may trigger this rule. */
    reliable_session_required: true,
  },
  CD_NOT_PERSISTED: {
    /** Only recognized literal `cd` / `Set-Location` syntax counts. */
    recognized_syntax_only: true,
    /** Next call in the same session starts from the pre-`cd` base cwd. */
    next_call_same_base_cwd: true,
    /** Only `exact` / `inferred` sessions may trigger this rule. */
    reliable_session_required: true,
  },
} as const;

/** Ordered, exhaustive list of path-transition values. */
export const PATH_TRANSITIONS: readonly PathTransition[] = [
  'SAME_DIR',
  'DESCENDANT',
  'ANCESTOR',
  'SIBLING',
  'REPO_SWITCH',
  'ANCHOR_RETURN',
  'UNRESOLVED',
] as const;

/** Session qualities that count as "reliable" for session-level findings. */
export const RELIABLE_SESSION_QUALITIES: readonly SessionQuality[] = [
  'exact',
  'inferred',
] as const;

export function isReliableSessionQuality(
  quality: SessionQuality,
): boolean {
  return (RELIABLE_SESSION_QUALITIES as readonly SessionQuality[]).includes(
    quality,
  );
}

// ---------------------------------------------------------------------------
// Privacy: fields that must NEVER appear in a persisted record.
// ---------------------------------------------------------------------------

export const FORBIDDEN_PERSISTED_FIELDS = [
  'command_text',
  'stdout',
  'stderr',
  'env',
  'prompt',
  'transcript',
] as const;

export type ForbiddenPersistedField =
  (typeof FORBIDDEN_PERSISTED_FIELDS)[number];

/**
 * Returns the forbidden field names present as own keys of `record`.
 * Pure helper for the store (T004) and privacy tests; an empty result
 * means the record is safe to persist. Field *values* are never inspected.
 */
export function findForbiddenPersistedFields(
  record: Readonly<Record<string, unknown>>,
): ForbiddenPersistedField[] {
  const found: ForbiddenPersistedField[] = [];
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(record, field)) {
      found.push(field);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Adapter inputs / outputs (transient — never persisted as-is).
// ---------------------------------------------------------------------------

/**
 * Codex CLI Hooks `PreToolUse` stdin (PROJECT_BOOK §3.1; T001 spike).
 * Only the fields RunScope reads are typed; unknown extra hook fields are
 * ignored by adapters, never persisted.
 */
export interface CodexPreToolUseInput {
  hook_event_name: 'PreToolUse';
  session_id: string;
  tool_use_id: string;
  tool_name: string;
  cwd: string;
  /** Raw tool input; classified in memory only, never persisted. */
  tool_input: unknown;
}

/** Codex CLI Hooks `PostToolUse` stdin. */
export interface CodexPostToolUseInput {
  hook_event_name: 'PostToolUse';
  session_id: string;
  tool_use_id: string;
  tool_name: string;
  cwd: string;
  tool_input: unknown;
  /** Raw tool response; classified / summarized in memory, never persisted. */
  tool_response: unknown;
  exit_code?: number;
  duration_ms?: number;
}

export type CodexHookInput = CodexPreToolUseInput | CodexPostToolUseInput;

/**
 * Explicit `runscope exec` wrapper input. The wrapper spawns the command
 * itself, so it is the only adapter that can truthfully observe `os_pid`.
 */
export interface ExecSpawnInput {
  cwd: string;
  command: string[];
}

/** Union of everything an adapter may receive. */
export type AdapterInput = CodexHookInput | ExecSpawnInput;

/**
 * What an adapter returns for one upstream input. `ignored` covers
 * unsupported events / tools / shells: the adapter reports why instead of
 * guessing fields to fill an event.
 */
export type AdapterResult =
  | { kind: 'event'; event: RunScopeEvent }
  | { kind: 'ignored'; reason: string };
