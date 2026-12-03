/**
 * P035 RunScope — retention / pruning (T004).
 *
 * Owner: T004. Consumes only the frozen `RunScopeEvent` shape
 * (`schema === 'runscope.event/v1'` + ISO `timestamp`) and the
 * `retention_days` value from a validated `RunScopeConfig`.
 *
 * Rules (PROJECT_BOOK §7.3, §10.2):
 * - `retention_days = 0` disables scheduled deletion entirely.
 * - Otherwise an event is expired when `now - timestamp` is strictly
 *   greater than `retention_days` days (an event exactly at the cutoff
 *   is kept: retention is "at least N days", not "at most").
 * - Pruning rewrites `events.jsonl` atomically (tmp file + rename, via
 *   `writeFileAtomic` in ./jsonl.ts). Surviving lines — valid and
 *   corrupt alike — are preserved VERBATIM, so pruning never
 *   re-serializes, reorders, or silently drops a line it cannot judge.
 * - Lines that cannot be judged (unparseable JSON, wrong schema, or an
 *   unparseable timestamp) are KEPT and counted separately: pruning must
 *   never delete data it cannot date.
 * - Findings (`runscope.finding/v1`) carry no timestamp in the frozen
 *   schema, so they cannot be pruned by age. They are left untouched by
 *   `pruneStore`; deleting them is `deleteAllData`'s job (jsonl.ts).
 *   This is a deliberate, documented limitation — see HANDOFF.
 * - Index after pruning (T012-FIX-01b): `pruneStore` rewrites
 *   `events.jsonl` when it deletes expired events. Since a fresh
 *   `JsonlStore` instance now seeds from the on-disk `index.json`
 *   (O(1)) instead of always re-scanning, a stale index left behind
 *   by pruning would be adopted as-is and its over-counted `events`
 *   would persist. `pruneStore` therefore rebuilds the index
 *   (`rebuildIndex`) right after a pruning rewrite, so the on-disk
 *   index is true again before any later instance seeds from it.
 *   When nothing was deleted (`rewritten: false`) the index is still
 *   true and is left untouched (no rebuild, no rewrite).
 */

import { readFile } from 'node:fs/promises';
import { EVENT_SCHEMA } from '../core/types.ts';
import type { RunScopeConfig } from '../core/types.ts';
import { eventsPath, readEventsFile, rebuildIndex, writeFileAtomic } from './jsonl.ts';

export const MS_PER_DAY = 86_400_000 as const;

/**
 * Cutoff instant: events older than this are expired. Returns null when
 * retention is disabled (`retention_days === 0`) — callers must treat
 * null as "delete nothing".
 */
export function retentionCutoff(
  retentionDays: number,
  now: Date = new Date(),
): Date | null {
  if (retentionDays === 0) return null;
  return new Date(now.getTime() - retentionDays * MS_PER_DAY);
}

/**
 * Pure expiry check. Unparseable timestamps are NEVER expired (fail
 * closed towards keeping data we cannot date). `now` defaults to the
 * current time; pass an explicit value in tests for determinism.
 */
export function isExpired(
  timestamp: string,
  retentionDays: number,
  now: Date = new Date(),
): boolean {
  if (retentionDays === 0) return false;
  const cutoff = retentionCutoff(retentionDays, now);
  if (cutoff === null) return false;
  const when = Date.parse(timestamp);
  if (Number.isNaN(when)) return false;
  return when < cutoff.getTime();
}

export interface PruneResult {
  /** Valid events deleted as expired. */
  deleted: number;
  /** Valid, unexpired events kept. */
  kept: number;
  /** Corrupt / wrong-schema lines kept verbatim (never judged). */
  keptCorrupt: number;
  /** Valid-schema lines with an unparseable timestamp, kept verbatim. */
  keptUnparseable: number;
  /** Total non-empty lines seen before pruning. */
  totalLines: number;
  /** True when the file was actually rewritten (deleted > 0). */
  rewritten: boolean;
}

/**
 * Prune one events JSONL file in place (atomically). Missing file is a
 * no-op returning zeros, not an error. When nothing is expired the file
 * is left byte-identical (no rewrite, `rewritten: false`).
 */
export async function pruneEventsFile(
  eventsFilePath: string,
  retentionDays: number,
  now: Date = new Date(),
): Promise<PruneResult> {
  const empty: PruneResult = {
    deleted: 0,
    kept: 0,
    keptCorrupt: 0,
    keptUnparseable: 0,
    totalLines: 0,
    rewritten: false,
  };
  let text: string;
  try {
    text = await readFile(eventsFilePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return empty;
    throw error;
  }
  if (retentionDays === 0) {
    // Retention disabled: count, do not touch.
    for (const line of text.split('\n')) {
      if (line.length === 0) continue;
      empty.totalLines += 1;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line) as unknown;
      } catch {
        empty.keptCorrupt += 1;
        continue;
      }
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as Record<string, unknown>)['schema'] === EVENT_SCHEMA &&
        typeof (parsed as Record<string, unknown>)['timestamp'] === 'string' &&
        !Number.isNaN(Date.parse((parsed as Record<string, unknown>)['timestamp'] as string))
      ) {
        empty.kept += 1;
      } else if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as Record<string, unknown>)['schema'] === EVENT_SCHEMA
      ) {
        empty.keptUnparseable += 1;
      } else {
        empty.keptCorrupt += 1;
      }
    }
    return empty;
  }

  const cutoff = retentionCutoff(retentionDays, now);
  const keptLines: string[] = [];
  const result: PruneResult = { ...empty };
  for (const line of text.split('\n')) {
    if (line.length === 0) continue;
    result.totalLines += 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch {
      result.keptCorrupt += 1;
      keptLines.push(line);
      continue;
    }
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as Record<string, unknown>)['schema'] !== EVENT_SCHEMA
    ) {
      result.keptCorrupt += 1;
      keptLines.push(line);
      continue;
    }
    const timestamp = (parsed as Record<string, unknown>)['timestamp'];
    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) {
      result.keptUnparseable += 1;
      keptLines.push(line);
      continue;
    }
    if (cutoff !== null && Date.parse(timestamp) < cutoff.getTime()) {
      result.deleted += 1;
      continue;
    }
    result.kept += 1;
    keptLines.push(line);
  }
  if (result.deleted === 0) return result;
  const content = keptLines.length > 0 ? `${keptLines.join('\n')}\n` : '';
  await writeFileAtomic(eventsFilePath, content);
  result.rewritten = true;
  return result;
}

export interface PruneStoreResult extends PruneResult {
  /** Retention value that was applied (`0` = disabled, nothing deleted). */
  retentionDays: number;
}

/**
 * Prune a store directory using its config's `retention_days`.
 * Findings are untouched (no timestamp — see header). The caller owns
 * the config; pass a validated config (e.g. from `loadConfigFile`).
 * After a pruning rewrite the on-disk `index.json` is rebuilt from a
 * scan (`rebuildIndex`), so a later fresh `JsonlStore` instance that
 * seeds from the index (T012-FIX-01b) sees true counts; the returned
 * `PruneStoreResult` is unchanged by that refresh (same fields and
 * values as before). When nothing was deleted the index is left
 * untouched.
 */
export async function pruneStore(
  dir: string,
  config: RunScopeConfig,
  now: Date = new Date(),
): Promise<PruneStoreResult> {
  const result = await pruneEventsFile(eventsPath(dir), config.retention_days, now);
  if (result.rewritten) await rebuildIndex(dir);
  return { ...result, retentionDays: config.retention_days };
}

/**
 * Count expired events in a store without deleting anything.
 * Corrupt lines are reported via `skipped` (they would be kept by prune).
 */
export async function countExpiredEvents(
  dir: string,
  retentionDays: number,
  now: Date = new Date(),
): Promise<{ expired: number; total: number; skipped: number }> {
  const { records, skipped, totalLines } = await readEventsFile(dir);
  let expired = 0;
  for (const event of records) {
    if (isExpired(event.timestamp, retentionDays, now)) expired += 1;
  }
  return { expired, total: totalLines, skipped };
}
