/**
 * P035 RunScope — command classifier (T005).
 *
 * Classifies one transient command string into `{ kind, family }` using
 * only the restricted syntax of PROJECT_BOOK.md v1.0.0 §3.5. It is NOT a
 * shell parser: there is no AST, no variable expansion, no command
 * substitution, no pipeline / redirection / multi-line handling, and no
 * execution. Anything outside the strict forms below is `UNKNOWN` (could
 * not be determined) or `OTHER` (a simple command that is neither a probe
 * nor a `cd` intent). Fail-closed by design: when in doubt, do not claim
 * `PATH_PROBE` or `CD_INTENT`.
 *
 * Recognized forms (after trimming leading/trailing whitespace):
 *
 * - `PATH_PROBE` — exactly one of, with no arguments:
 *   `pwd`, `pwd -P`, `Get-Location`, `gl`, `ls`, `dir`, `Get-ChildItem`.
 *   Any extra argument (`ls /some/path`, `pwd -L`) is not a probe.
 * - `CD_INTENT` — exactly one of:
 *   POSIX `cd <literal-path>` or `cd -- <literal-path>`;
 *   PowerShell `Set-Location <literal-path>` or
 *   `Push-Location <literal-path>`.
 *
 * A "literal path" is a single whitespace-free token that contains no
 * quote, variable/substitution marker, glob character, comment marker,
 * or leading `~` (tilde expansion). A leading `-` is rejected unless it
 * follows `--` (POSIX `cd` only). A trailing backslash is rejected
 * except on a Windows drive-absolute (`C:\...`) or UNC (`\\server\share`)
 * path, where it is part of the path itself.
 *
 * Case rules (no shell is known from the string alone, so the rules are
 * split by where the name can only mean one thing):
 * - `pwd`, `ls`, `cd`, `dir` match case-SENSITIVELY (POSIX). `PWD`,
 *   `CD`, `LS`, `DIR` are not recognized — the task card pins this for
 *   POSIX. (`dir` is also a POSIX coreutils command, so exact case is
 *   the fail-closed choice.)
 * - `Get-Location`, `gl`, `Get-ChildItem`, `Set-Location`,
 *   `Push-Location` match case-INSENSITIVELY, because PowerShell itself
 *   is case-insensitive and these names have no POSIX counterpart. The
 *   returned family is always the canonical allowlist spelling.
 *
 * Kind / family split for unrecognized input:
 * - Empty, blank, or non-string input -> `UNKNOWN` / `unknown`.
 * - Input containing complex shell syntax (operators, redirections,
 *   pipes, `;`, `&`, `$`, backticks, glob characters, brackets,
 *   braces, parens, a `#` comment token, or an embedded newline/CR)
 *   -> `UNKNOWN`, with the family of the first word when it is a known
 *   command word, else `unknown`.
 * - A simple single command whose first word is known but whose form
 *   does not match a strict probe / cd form (extra arguments, bare
 *   `cd`, `pwd -L`, quoted paths, `~` paths, ...) -> `OTHER` with that
 *   word's family.
 * - A simple single command whose first word is not on the allowlist
 *   (`git status`, `npm test`, ...) -> `OTHER` / `other`.
 *
 * Purity / privacy (PROJECT_BOOK §10; PLAN §0.1 rule 5): this module is
 * a pure in-memory function. It imports no `fs`, `child_process`, or
 * network module, never writes to disk, never spawns a shell, never
 * retains the input, and returns only `{ kind, family }` — the raw
 * command string never appears in the result. Callers (adapters) must
 * drop the raw command after calling this function.
 */

import type { CommandFamily, CommandKind } from './types.ts';

/** In-memory classification result. Only these two fields are persisted. */
export interface CommandClassification {
  kind: CommandKind;
  family: CommandFamily;
}

/**
 * Characters that mark an input as complex shell syntax rather than a
 * single simple command. Their presence forces `UNKNOWN` (see above).
 * Note: `%` is NOT in this set — it is only rejected inside a `cd`
 * path token (CMD-style `%VAR%` expansion); elsewhere it is inert.
 */
const COMPLEX_SYNTAX_CHARS: ReadonlySet<string> = new Set([
  '$', // variable / command-substitution expansion: $HOME, $(...), ${...}
  '`', // legacy command substitution
  ';', // command separator
  '|', // pipe
  '&', // background / logical AND
  '<', // redirection
  '>', // redirection
  '(', // subshell / grouping
  ')', // subshell / grouping
  '{', // brace expansion / script block
  '}', // brace expansion / script block
  '*', // glob
  '?', // glob
  '[', // glob character class
  ']', // glob character class
]);

/** Windows drive-absolute path: `C:\...` or `C:/...`. */
const WINDOWS_DRIVE_ABSOLUTE = /^[A-Za-z]:[\\/]/;

/** UNC path: `\\server\share...`. */
const UNC_PATH = /^\\\\[^\\]+\\[^\\]+/;

/**
 * Maps a command word to its canonical allowlist family, applying the
 * case rules documented above. Returns `null` for words not on the
 * allowlist (including wrongly-cased POSIX words such as `PWD`).
 */
function familyOfWord(word: string): CommandFamily | null {
  // POSIX words: exact case only.
  switch (word) {
    case 'pwd':
      return 'pwd';
    case 'ls':
      return 'ls';
    case 'dir':
      return 'dir';
    case 'cd':
      return 'cd';
    default:
      break;
  }
  // PowerShell cmdlet / alias names: PowerShell is case-insensitive and
  // these names have no POSIX counterpart, so fold case.
  switch (word.toLowerCase()) {
    case 'get-location':
      return 'Get-Location';
    case 'gl':
      return 'gl';
    case 'get-childitem':
      return 'Get-ChildItem';
    case 'set-location':
      return 'Set-Location';
    case 'push-location':
      return 'Push-Location';
    default:
      return null;
  }
}

/**
 * The leading bare command word of `input`, if the input starts with one:
 * the longest leading run of word characters (`Get-Location` included).
 * Returns `''` when the input starts with a metacharacter, quote, or
 * other non-word character (`(pwd)`, `` `pwd` ``, `# comment`). Used only
 * to name the family of an otherwise unrecognized input; the strict
 * probe / cd forms below always work from the whitespace-split tokens.
 */
function leadingWord(input: string): string {
  const match = /^[A-Za-z0-9_][A-Za-z0-9_.-]*/.exec(input);
  return match === null ? '' : match[0];
}

/**
 * Whether `token` is a literal path (see module docs). `afterDoubleDash`
 * is true only for the path following POSIX `cd --`, where a leading `-`
 * is a literal directory name rather than an option.
 */
function isLiteralPathToken(
  token: string,
  afterDoubleDash: boolean,
): boolean {
  if (token.length === 0) {
    return false;
  }
  // An option-looking token is not a literal path — unless `--` ended
  // option parsing (POSIX `cd -- -weird` names a directory `-weird`).
  if (!afterDoubleDash && token.startsWith('-')) {
    return false;
  }
  // Tilde expansion (`~/x`, `~user`) is not a literal path.
  if (token.startsWith('~')) {
    return false;
  }
  // A `#` token starts a shell comment; there is no path at all.
  if (token.startsWith('#')) {
    return false;
  }
  // Quotes mean the shell, not the literal text, decides the path.
  // `%VAR%` is CMD-style variable expansion.
  for (const ch of token) {
    if (ch === '"' || ch === "'" || ch === '%') {
      return false;
    }
  }
  // A trailing backslash is a line continuation / escape outside a
  // Windows absolute path, so it is not a literal path there.
  if (
    token.endsWith('\\') &&
    !WINDOWS_DRIVE_ABSOLUTE.test(token) &&
    !UNC_PATH.test(token)
  ) {
    return false;
  }
  return true;
}

/**
 * Classifies one command string. Pure function: no I/O, no shell, no
 * network, no retained input. Non-string input (possible only from
 * untyped JS callers) is `UNKNOWN` / `unknown`.
 */
export function classifyCommand(command: string): CommandClassification {
  if (typeof command !== 'string') {
    return { kind: 'UNKNOWN', family: 'unknown' };
  }
  const trimmed = command.trim();
  if (trimmed.length === 0) {
    return { kind: 'UNKNOWN', family: 'unknown' };
  }
  // An embedded newline / carriage return is multi-line shell syntax,
  // never a single simple command. (A trailing newline is already gone:
  // `trim()` removed it.)
  const tokens = trimmed.split(/\s+/);
  const word = leadingWord(trimmed);
  const family = familyOfWord(word);
  if (trimmed.includes('\n') || trimmed.includes('\r')) {
    return { kind: 'UNKNOWN', family: family ?? 'unknown' };
  }
  // Complex shell syntax anywhere in the input: cannot determine the
  // form, so UNKNOWN. A `#` token is a comment marker with the same
  // effect. (The command word itself may still be identifiable.)
  let hasComplexSyntax = tokens.some((token) => token.startsWith('#'));
  if (!hasComplexSyntax) {
    for (const ch of trimmed) {
      if (COMPLEX_SYNTAX_CHARS.has(ch)) {
        hasComplexSyntax = true;
        break;
      }
    }
  }
  if (hasComplexSyntax) {
    return { kind: 'UNKNOWN', family: family ?? 'unknown' };
  }

  // --- PATH_PROBE: exact forms only, no arguments. ----------------------
  if (tokens.length === 1) {
    switch (family) {
      case 'pwd':
      case 'ls':
      case 'dir':
      case 'Get-Location':
      case 'gl':
      case 'Get-ChildItem':
        return { kind: 'PATH_PROBE', family };
      default:
        break;
    }
  }
  if (tokens.length === 2 && family === 'pwd' && tokens[1] === '-P') {
    return { kind: 'PATH_PROBE', family: 'pwd' };
  }

  // --- CD_INTENT: POSIX `cd` / `cd --` + literal path. ------------------
  if (family === 'cd') {
    if (tokens.length === 2) {
      const target = tokens[1];
      if (target !== undefined && isLiteralPathToken(target, false)) {
        return { kind: 'CD_INTENT', family: 'cd' };
      }
    }
    if (tokens.length === 3 && tokens[1] === '--') {
      const target = tokens[2];
      if (target !== undefined && isLiteralPathToken(target, true)) {
        return { kind: 'CD_INTENT', family: 'cd' };
      }
    }
  }

  // --- CD_INTENT: PowerShell Set-/Push-Location + literal path. ---------
  // No `--` form: PowerShell has no `--` end-of-parameters convention
  // for these cmdlets, so `Set-Location -- <path>` is not recognized.
  if (family === 'Set-Location' || family === 'Push-Location') {
    if (tokens.length === 2) {
      const target = tokens[1];
      if (target !== undefined && isLiteralPathToken(target, false)) {
        return { kind: 'CD_INTENT', family };
      }
    }
  }

  // Known command word, simple command, but not a strict probe / cd
  // form (extra arguments, bare `cd`, quoted / `~` paths, ...).
  if (family !== null) {
    return { kind: 'OTHER', family };
  }
  // Unknown command word: still a simple command, just not on the list.
  return { kind: 'OTHER', family: 'other' };
}
