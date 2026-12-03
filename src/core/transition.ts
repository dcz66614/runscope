/**
 * P035 RunScope — path-transition classification (T006).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.4, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T006). Consumes only the frozen contract in `./types.ts`
 * (`PathTransition`) and the path primitives in `./path-normalize.ts`
 * (`makeCwdKey`, `getRelativePath`); it does not modify them.
 *
 * A transition is a FACT about the relation between two adjacent events
 * in one group (one reliable session, or one workspace timeline), never
 * an error. Directory changes are recorded, not alarmed on
 * (PROJECT_BOOK §3.4: "目录变化本身不是错误").
 *
 * Priority order (fixed by the T006 card; see `classifyTransition`):
 *   1. `REPO_SWITCH`  — both `repo_root`s non-null and different.
 *   2. `ANCHOR_RETURN` — next cwd is the session anchor, previous is not.
 *   3. `UNRESOLVED`   — either cwd is null.
 *   4. `SAME_DIR`     — equal `cwd_key`.
 *   5. `DESCENDANT`   — next cwd is below the previous cwd.
 *   6. `ANCESTOR`     — previous cwd is below the next cwd.
 *   7. `SIBLING`      — every other pair of resolved, distinct cwds.
 *
 * Documented decision (T006 card leaves the remainder open): step 7
 * covers ALL remaining resolved pairs, not only directories sharing a
 * parent. The frozen `PathTransition` vocabulary has no `UNRELATED`
 * value, and `UNRESOLVED` is reserved for "a cwd could not be
 * resolved" (step 3). Two distinct resolved directories that neither
 * contain the other are on different branches of the tree; calling
 * that `SIBLING` keeps the relation total — every resolved pair gets
 * exactly one transition — which is what the timeline layer (T010)
 * needs. Same-parent pairs are the prototypical `SIBLING` case and are
 * tested explicitly, as are different-parent pairs.
 *
 * Purity: this module is a pure function of its arguments. No I/O, no
 * shell, no network, no retained state.
 */

import type { PathTransition, RunScopeEvent } from './types.ts';
import {
  detectPlatform,
  getRelativePath,
  makeCwdKey,
  pathModule,
} from './path-normalize.ts';
import type { PathPlatform } from './path-normalize.ts';

/**
 * One classified step between two adjacent events of the same group.
 * `session_id` / `workspace_id` identify the group the pair belongs
 * to (exactly one of them is the grouping key; see `analyzer.ts`).
 */
export interface TransitionRecord {
  from_event_id: string;
  to_event_id: string;
  transition: PathTransition;
  from_cwd: string | null;
  to_cwd: string | null;
  session_id: string | null;
  workspace_id: string | null;
}

export interface ClassifyTransitionOptions {
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
}

/**
 * Classify the relation between two adjacent events in one group.
 *
 * @param prev - the earlier event in the group.
 * @param next - the later event in the group.
 * @param anchorCwdKey - the group's session-anchor comparison key
 *   (`cwd_key` of the first resolved cwd, or the explicit workspace
 *   root key when the caller configured one); `null` when the group
 *   has no anchor yet, in which case no `ANCHOR_RETURN` is possible.
 * @param options - platform override for path comparison.
 *
 * Priority is exactly the list in the module header. Note the two
 * consequences of that order, both covered by tests:
 * - A repo switch wins over an anchor return: moving to the anchor
 *   directory of a *different* repository is a `REPO_SWITCH`, not an
 *   `ANCHOR_RETURN`.
 * - An anchor return wins over `UNRESOLVED`: when the next cwd IS the
 *   anchor, the pair is an `ANCHOR_RETURN` even if the previous cwd
 *   is null (unknown where it came from, known where it landed).
 */
export function classifyTransition(
  prev: RunScopeEvent,
  next: RunScopeEvent,
  anchorCwdKey: string | null,
  options: ClassifyTransitionOptions = {},
): PathTransition {
  const platform = options.platform ?? detectPlatform();

  // 1. REPO_SWITCH: both repo roots known and different. Compared by
  // key (case-folded on Windows) so `C:\Repo` and `c:\repo` are the
  // same repository.
  if (
    prev.repo_root !== null &&
    next.repo_root !== null &&
    makeCwdKey(prev.repo_root, platform) !==
      makeCwdKey(next.repo_root, platform)
  ) {
    return 'REPO_SWITCH';
  }

  // 2. ANCHOR_RETURN: the next call lands on the anchor while the
  // previous call was elsewhere (previous key differs from the
  // anchor; a null previous key differs from any anchor by
  // definition). Staying on the anchor is NOT a return — it falls
  // through to SAME_DIR below.
  if (
    anchorCwdKey !== null &&
    next.cwd_key !== null &&
    next.cwd_key === anchorCwdKey &&
    prev.cwd_key !== anchorCwdKey
  ) {
    return 'ANCHOR_RETURN';
  }

  // 3. UNRESOLVED: either cwd could not be resolved, so no spatial
  // relation can be computed. Never guess a relation from a null cwd.
  if (prev.cwd === null || next.cwd === null) {
    return 'UNRESOLVED';
  }

  // 4. SAME_DIR: equal comparison keys (case-insensitive on Windows).
  if (
    prev.cwd_key !== null &&
    next.cwd_key !== null &&
    prev.cwd_key === next.cwd_key
  ) {
    return 'SAME_DIR';
  }

  // 5./6. Containment via `path.relative()` — never string prefixes
  // (see `getRelativePath` in path-normalize.ts).
  if (getRelativePath(prev.cwd, next.cwd, platform) !== null) {
    return 'DESCENDANT';
  }
  if (getRelativePath(next.cwd, prev.cwd, platform) !== null) {
    return 'ANCESTOR';
  }

  // 7. SIBLING: any two distinct resolved directories that neither
  // contain the other — same-parent pairs and different-parent pairs
  // alike (see the documented decision in the module header).
  return 'SIBLING';
}

/**
 * Whether two absolute display paths share a parent directory under
 * the platform's comparison rules. Used by tests to name the
 * prototypical `SIBLING` case; the classifier itself does not need
 * this distinction (see step 7 above).
 */
export function shareParentDirectory(
  a: string,
  b: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  const pm = pathModule(platform);
  return (
    makeCwdKey(pm.dirname(a), platform) ===
    makeCwdKey(pm.dirname(b), platform)
  );
}
