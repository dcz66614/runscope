/**
 * P035 RunScope — local configuration, initial types + defaults (T002).
 *
 * Owner: T002 (initial types only). The store implementation — atomic file
 * write, load, merge, retention/prune — belongs to T004 and must only
 * accept configs that pass `isValidConfig` below. No I/O happens here.
 *
 * Source: PROJECT_BOOK.md v1.0.0 §7.3, IMPLEMENTATION_PLAN.md v1.0.0 §3.
 */

import { CONFIG_SCHEMA, RULES } from '../core/types.ts';
import type { RunScopeConfig } from '../core/types.ts';

export type { RunScopeConfig } from '../core/types.ts';

/** Default config shipped by `runscope init` (PROJECT_BOOK §7.3). */
export const DEFAULT_CONFIG: RunScopeConfig = {
  schema: CONFIG_SCHEMA,
  storage: 'platform-default',
  retention_days: 30,
  capture: {
    store_command_text: false,
    store_output: false,
    store_environment: false,
  },
  analysis: {
    probe_loop_min_count: RULES.PATH_PROBE_LOOP.min_consecutive_probes,
    probe_loop_max_gap_seconds: RULES.PATH_PROBE_LOOP.max_window_seconds,
    probe_loop_consecutive_only: true,
  },
  workspace_roots: [],
};

/** Fresh deep copy of the defaults; mutating the result never touches DEFAULT_CONFIG. */
export function createDefaultConfig(): RunScopeConfig {
  return {
    ...DEFAULT_CONFIG,
    capture: { ...DEFAULT_CONFIG.capture },
    analysis: { ...DEFAULT_CONFIG.analysis },
    workspace_roots: [...DEFAULT_CONFIG.workspace_roots],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Pure structural guard for a parsed config (e.g. from JSON on disk).
 * Accepts only configs whose privacy switches are literally `false` — a
 * config asking to store command text / output / environment is rejected,
 * not silently coerced. Analysis values must stay within sane bounds; the
 * frozen RULES values are the defaults, not a hard equality check, so a
 * user may tighten them (never loosen below min_consecutive_probes = 2).
 * Since T013-FIX-01 the analysis values are CONSUMED, not decorative
 * (F-08, option (a)): the CLI passes them to `analyzeEvents` as
 * `AnalyzerOptions` overrides for timeline/report.
 */
export function isValidConfig(value: unknown): value is RunScopeConfig {
  if (!isRecord(value)) return false;
  if (value['schema'] !== CONFIG_SCHEMA) return false;
  if (value['storage'] !== 'platform-default') return false;
  if (!isNonNegativeInteger(value['retention_days'])) return false;

  const capture = value['capture'];
  if (!isRecord(capture)) return false;
  if (
    capture['store_command_text'] !== false ||
    capture['store_output'] !== false ||
    capture['store_environment'] !== false
  ) {
    return false;
  }

  const analysis = value['analysis'];
  if (!isRecord(analysis)) return false;
  const minCount = analysis['probe_loop_min_count'];
  const maxGap = analysis['probe_loop_max_gap_seconds'];
  const consecutiveOnly = analysis['probe_loop_consecutive_only'];
  if (typeof minCount !== 'number' || !Number.isInteger(minCount) || minCount < 2) return false;
  if (typeof maxGap !== 'number' || !(maxGap > 0)) return false;
  if (typeof consecutiveOnly !== 'boolean') return false;

  const roots = value['workspace_roots'];
  if (!Array.isArray(roots) || !roots.every((r) => typeof r === 'string')) return false;

  return true;
}
