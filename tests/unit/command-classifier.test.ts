/**
 * P035-T005 command classifier tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run with `node --test tests/unit/command-classifier.test.ts` or via
 * `npm test` (which runs the whole committed unit suite).
 *
 * Coverage contract (task card): every allowlist item's positive case;
 * negative cases with arguments / pipes / variables / command
 * substitution (must be UNKNOWN/OTHER, never PATH_PROBE/CD_INTENT);
 * empty and blank input; case boundaries (`PWD`, `CD` in POSIX must not
 * be misclassified); and the privacy invariant (the raw command never
 * appears in the result, and classifying writes nothing to disk).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyCommand } from '../../src/core/command-classifier.ts';
import type { CommandClassification } from '../../src/core/command-classifier.ts';
import type { CommandFamily, CommandKind } from '../../src/core/types.ts';

/** The 11-value family allowlist (PROJECT_BOOK §7.1; types.ts). */
const FAMILIES: readonly CommandFamily[] = [
  'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
  'cd', 'Set-Location', 'Push-Location', 'other', 'unknown',
];

/** Table-driven cases: [input, expected kind, expected family]. */
type Case = [string, CommandKind, CommandFamily];

const PATH_PROBE_CASES: Case[] = [
  // Bare probes, POSIX.
  ['pwd', 'PATH_PROBE', 'pwd'],
  ['  pwd  ', 'PATH_PROBE', 'pwd'],
  ['\tpwd\t', 'PATH_PROBE', 'pwd'],
  ['pwd -P', 'PATH_PROBE', 'pwd'],
  ['pwd  -P', 'PATH_PROBE', 'pwd'],
  ['ls', 'PATH_PROBE', 'ls'],
  ['  ls', 'PATH_PROBE', 'ls'],
  ['dir', 'PATH_PROBE', 'dir'],
  // PowerShell probes, canonical spelling.
  ['Get-Location', 'PATH_PROBE', 'Get-Location'],
  ['gl', 'PATH_PROBE', 'gl'],
  ['Get-ChildItem', 'PATH_PROBE', 'Get-ChildItem'],
  // PowerShell is case-insensitive, so folded cmdlet spellings count.
  ['get-location', 'PATH_PROBE', 'Get-Location'],
  ['GET-LOCATION', 'PATH_PROBE', 'Get-Location'],
  ['Get-location', 'PATH_PROBE', 'Get-Location'],
  ['GL', 'PATH_PROBE', 'gl'],
  ['Gl', 'PATH_PROBE', 'gl'],
  ['get-childitem', 'PATH_PROBE', 'Get-ChildItem'],
  ['GET-CHILDITEM', 'PATH_PROBE', 'Get-ChildItem'],
];

const CD_INTENT_CASES: Case[] = [
  // POSIX cd + literal path.
  ['cd /tmp', 'CD_INTENT', 'cd'],
  ['  cd /tmp  ', 'CD_INTENT', 'cd'],
  ['cd ..', 'CD_INTENT', 'cd'],
  ['cd .', 'CD_INTENT', 'cd'],
  ['cd /', 'CD_INTENT', 'cd'],
  ['cd apps/web', 'CD_INTENT', 'cd'],
  ['cd relative/path', 'CD_INTENT', 'cd'],
  ['cd /tmp/foo/', 'CD_INTENT', 'cd'],
  ['cd /tmp/my-dir_1', 'CD_INTENT', 'cd'],
  ['cd /tmp/a~b', 'CD_INTENT', 'cd'],
  // POSIX cd -- : option-looking names become literal paths.
  ['cd -- /tmp', 'CD_INTENT', 'cd'],
  ['cd -- -weird', 'CD_INTENT', 'cd'],
  ['cd -- -P', 'CD_INTENT', 'cd'],
  ['cd -- --', 'CD_INTENT', 'cd'],
  // Windows-style paths (backslash is part of the path, not an escape,
  // when the token is drive-absolute or UNC).
  ['cd C:\\Users\\sam', 'CD_INTENT', 'cd'],
  ['cd C:\\', 'CD_INTENT', 'cd'],
  // PowerShell Set-/Push-Location + literal path.
  ['Set-Location /tmp', 'CD_INTENT', 'Set-Location'],
  ['set-location C:\\Users\\sam', 'CD_INTENT', 'Set-Location'],
  ['SET-LOCATION /tmp', 'CD_INTENT', 'Set-Location'],
  ['Push-Location /tmp', 'CD_INTENT', 'Push-Location'],
  ['push-location ..', 'CD_INTENT', 'Push-Location'],
  ['PUSH-LOCATION /tmp', 'CD_INTENT', 'Push-Location'],
  ['Set-Location C:\\', 'CD_INTENT', 'Set-Location'],
  ['Set-Location \\\\server\\share', 'CD_INTENT', 'Set-Location'],
  ['Set-Location HKLM:\\Software', 'CD_INTENT', 'Set-Location'],
];

const OTHER_CASES: Case[] = [
  // Probes with arguments are NOT probes — but still simple commands.
  ['ls /some/path', 'OTHER', 'ls'],
  ['ls -la', 'OTHER', 'ls'],
  ['ls -a /tmp', 'OTHER', 'ls'],
  ['pwd -L', 'OTHER', 'pwd'],
  ['pwd -p', 'OTHER', 'pwd'],
  ['pwd -P -L', 'OTHER', 'pwd'],
  ['pwd -- -P', 'OTHER', 'pwd'],
  ['dir /w', 'OTHER', 'dir'],
  ['Get-Location -Stack', 'OTHER', 'Get-Location'],
  ['gl -Stack', 'OTHER', 'gl'],
  ['Get-ChildItem -Recurse', 'OTHER', 'Get-ChildItem'],
  ['get-location -PSProvider FileSystem', 'OTHER', 'Get-Location'],
  // Bare cd / Set-Location / Push-Location: no literal path given.
  ['cd', 'OTHER', 'cd'],
  ['cd --', 'OTHER', 'cd'],
  ['Set-Location', 'OTHER', 'Set-Location'],
  ['Push-Location', 'OTHER', 'Push-Location'],
  // cd forms that are not literal paths (option, tilde, quotes, extra arg).
  ['cd -', 'OTHER', 'cd'],
  ['cd -P /tmp', 'OTHER', 'cd'],
  ['cd ~/projects', 'OTHER', 'cd'],
  ['cd ~user', 'OTHER', 'cd'],
  ['cd "/tmp/foo"', 'OTHER', 'cd'],
  ["cd '/tmp/foo'", 'OTHER', 'cd'],
  ['cd /tmp/foo bar', 'OTHER', 'cd'],
  ['cd foo\\', 'OTHER', 'cd'],
  ['cd %USERPROFILE%', 'OTHER', 'cd'],
  // PowerShell named parameters are not the positional literal form.
  ['Set-Location -Path /tmp', 'OTHER', 'Set-Location'],
  ['Set-Location -LiteralPath /tmp', 'OTHER', 'Set-Location'],
  ['Push-Location -StackName x /tmp', 'OTHER', 'Push-Location'],
  ['Set-Location -- /tmp', 'OTHER', 'Set-Location'],
  // Case boundary: POSIX words are case-sensitive — these are not the
  // POSIX commands at all, so they fall to OTHER/other, never a probe
  // or cd intent with a POSIX family.
  ['PWD', 'OTHER', 'other'],
  ['CD /tmp', 'OTHER', 'other'],
  ['LS', 'OTHER', 'other'],
  ['DIR', 'OTHER', 'other'],
  ['Pwd', 'OTHER', 'other'],
  ['Cd /tmp', 'OTHER', 'other'],
  // Unknown command words are simple commands, not on the allowlist.
  ['git status', 'OTHER', 'other'],
  ['npm test', 'OTHER', 'other'],
  ['echo hello', 'OTHER', 'other'],
  ['foobar', 'OTHER', 'other'],
  ['pwdx', 'OTHER', 'other'],
  ['cdx /tmp', 'OTHER', 'other'],
  ['Get-Locationx', 'OTHER', 'other'],
  ['~/x', 'OTHER', 'other'],
];

const UNKNOWN_CASES: Case[] = [
  // Empty / blank input.
  ['', 'UNKNOWN', 'unknown'],
  ['   ', 'UNKNOWN', 'unknown'],
  ['\t\n ', 'UNKNOWN', 'unknown'],
  // Pipelines, separators, redirections, backgrounding.
  ['pwd && ls', 'UNKNOWN', 'pwd'],
  ['ls | head', 'UNKNOWN', 'ls'],
  ['ls /some/path | head', 'UNKNOWN', 'ls'],
  ['pwd; ls', 'UNKNOWN', 'pwd'],
  ['ls > /tmp/out', 'UNKNOWN', 'ls'],
  ['ls 2>/dev/null', 'UNKNOWN', 'ls'],
  ['cd /tmp && ls', 'UNKNOWN', 'cd'],
  ['cd /tmp; pwd', 'UNKNOWN', 'cd'],
  ['pwd & ls', 'UNKNOWN', 'pwd'],
  ['Get-Location | Format-Table', 'UNKNOWN', 'Get-Location'],
  // Variable expansion, command substitution, globs, comments.
  ['cd $HOME', 'UNKNOWN', 'cd'],
  ['cd ${HOME}/x', 'UNKNOWN', 'cd'],
  ['cd $(pwd)', 'UNKNOWN', 'cd'],
  ['cd `pwd`', 'UNKNOWN', 'cd'],
  ['ls $HOME', 'UNKNOWN', 'ls'],
  ['ls *.ts', 'UNKNOWN', 'ls'],
  ['cd /tmp/*.txt', 'UNKNOWN', 'cd'],
  ['cd -- $HOME', 'UNKNOWN', 'cd'],
  ['Set-Location $HOME', 'UNKNOWN', 'Set-Location'],
  ['ls # comment', 'UNKNOWN', 'ls'],
  ['# just a comment', 'UNKNOWN', 'unknown'],
  // Multi-line input is never a single simple command.
  ['cd /tmp\nls', 'UNKNOWN', 'cd'],
  ['pwd\nls', 'UNKNOWN', 'pwd'],
  ['cd /tmp\r\nls', 'UNKNOWN', 'cd'],
  ['ls \n ls', 'UNKNOWN', 'ls'],
  // Unparseable as a command at all.
  ['$(pwd)', 'UNKNOWN', 'unknown'],
  ['`pwd`', 'UNKNOWN', 'unknown'],
  ['(pwd)', 'UNKNOWN', 'unknown'],
  ['{ pwd; }', 'UNKNOWN', 'unknown'],
];

const ALL_CASES: Case[] = [
  ...PATH_PROBE_CASES,
  ...CD_INTENT_CASES,
  ...OTHER_CASES,
  ...UNKNOWN_CASES,
];

for (const [input, kind, family] of ALL_CASES) {
  test(`classify ${JSON.stringify(input)} -> ${kind}/${family}`, () => {
    assert.deepEqual(classifyCommand(input), { kind, family });
  });
}

test('allowlist: every result family is one of the 11 frozen values', () => {
  const corpus: string[] = [
    ...ALL_CASES.map(([input]) => input),
    'pwd -P -P', 'ls --help', 'cd -- --help', 'Get-Location -Verbose',
    'Set-Location -WhatIf', 'unknown-cmd --flag', '', '   ', 'a;b',
    'echo $((1+2))', 'cd /tmp\tfoo', 'ls\t-a',
  ];
  for (const input of corpus) {
    const result = classifyCommand(input);
    assert.ok(
      (FAMILIES as readonly string[]).includes(result.family),
      `${JSON.stringify(input)} produced non-allowlist family ${result.family}`,
    );
    assert.ok(
      (['PATH_PROBE', 'CD_INTENT', 'OTHER', 'UNKNOWN'] as readonly string[]).includes(result.kind),
      `${JSON.stringify(input)} produced unknown kind ${result.kind}`,
    );
  }
});

test('kind/family pairing: probes only carry probe families, cd only cd families', () => {
  const probeFamilies: CommandFamily[] = [
    'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
  ];
  const cdFamilies: CommandFamily[] = ['cd', 'Set-Location', 'Push-Location'];
  for (const [input, kind, family] of ALL_CASES) {
    if (kind === 'PATH_PROBE') {
      assert.ok(
        (probeFamilies as readonly string[]).includes(family),
        `${JSON.stringify(input)}: PATH_PROBE with family ${family}`,
      );
    }
    if (kind === 'CD_INTENT') {
      assert.ok(
        (cdFamilies as readonly string[]).includes(family),
        `${JSON.stringify(input)}: CD_INTENT with family ${family}`,
      );
    }
  }
});

test('case boundary: POSIX PWD/CD/LS/DIR never become a probe or cd intent', () => {
  for (const input of ['PWD', 'PWD -P', 'CD /tmp', 'CD -- /tmp', 'LS', 'LS -la', 'DIR', 'DIR /w', 'Pwd', 'Cd /tmp']) {
    const result = classifyCommand(input);
    assert.notEqual(result.kind, 'PATH_PROBE', input);
    assert.notEqual(result.kind, 'CD_INTENT', input);
    assert.equal(result.family, 'other', input);
  }
});

test('determinism: same input always gives the same result object', () => {
  for (const input of ['pwd', 'cd /tmp', 'ls /x', 'pwd && ls', '', 'Get-Location']) {
    assert.deepEqual(classifyCommand(input), classifyCommand(input));
  }
});

test('non-string input is UNKNOWN/unknown (defensive, for untyped JS callers)', () => {
  const bad = [null, undefined, 42, {}, ['pwd']] as unknown as string[];
  for (const input of bad) {
    assert.deepEqual(classifyCommand(input), { kind: 'UNKNOWN', family: 'unknown' });
  }
});

test('privacy: the result never contains the raw command text', () => {
  const marker = 'RUNSCOPE_T005_MARKER_7f3a9_secret_path';
  const inputs = [
    `cd /tmp/${marker}`,
    `ls /some/${marker}`,
    `pwd && echo ${marker}`,
    `Set-Location C:\\${marker}`,
  ];
  for (const input of inputs) {
    const result: CommandClassification = classifyCommand(input);
    assert.deepEqual(Object.keys(result).sort(), ['family', 'kind']);
    assert.ok(
      !JSON.stringify(result).includes(marker),
      `result leaks raw command for ${JSON.stringify(input)}`,
    );
  }
});

test('privacy: classifying writes nothing to disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runscope-t005-'));
  try {
    const before = readdirSync(dir).sort();
    const marker = 'RUNSCOPE_T005_MARKER_7f3a9_secret_path';
    for (const input of [
      'pwd', `cd /tmp/${marker}`, 'ls /x', 'pwd && ls',
      'Set-Location C:\\Users\\sam', '',
    ]) {
      classifyCommand(input);
    }
    const after = readdirSync(dir).sort();
    assert.deepEqual(after, before, 'classifier created files in the temp dir');
    // The marker must not be findable in any file the classifier could
    // have written (there should be no files at all).
    assert.equal(after.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('privacy: classifier source imports no fs, shell, or network module', () => {
  const source = readFileSync(
    new URL('../../src/core/command-classifier.ts', import.meta.url),
    'utf8',
  );
  // No import may name anything but the frozen types module, and no
  // shell / file / network API name may appear. (A bare `exec(` is NOT
  // checked: `RegExp.exec(` is legitimate and used by leadingWord.)
  const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(imports, ['./types.ts']);
  for (const forbidden of [
    'node:fs', 'node:child_process', 'node:net', 'node:http',
    'writeFile', 'appendFile', 'execSync', 'execFile', 'spawnSync',
    'fetch(', 'require(',
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `classifier source must not contain ${forbidden}`,
    );
  }
  assert.ok(source.includes("from './types.ts'"), 'classifier must consume frozen types');
});
