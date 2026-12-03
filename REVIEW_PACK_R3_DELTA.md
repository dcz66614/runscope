# P035 RunScope — R3 增量审查包（REVIEW_PACK_R3_DELTA.md）

版本 `0.1.0`（RC），最终冻结 **rc6**；冻结基线 `4e4fe01`；内容冻结 commit
与打包 commit 见 `REVIEW_INDEX.md` §1 与 §11。本文件是终审第 4 轮（R4）
的增量审查包，只覆盖 rc4 → rc5/rc6 的改动文件。

## 1. 范围与核对方法

- 基线：rc4 内容冻结 commit `d72dc3b`（完整
  `d72dc3b15e425b46558ee4f8b4b7bce71284a81f`）。
- 改后：rc5/rc6 内容冻结 commit `f7c2c89`（完整
  `f7c2c89ed220df88e559960f3316d47c66ad17d5`；FIX-R2-06 内容冻结）。
  FIX-R3-01 不改任何产品代码与测试，f7c2c89 的产品代码与 rc6 逐字节一致。
- diff 统计：`git diff d72dc3b f7c2c89 --stat` = **7 个文件，137 插入 /
  24 删除**（1 个产品代码文件 + 6 个测试文件）。
- 源码树指纹：`git ls-files -s src tests integrations | sha256sum` =
  `ab0da1fe97ef609e964f16ccf9e5a43ec4f5cf5a8c53532b04e6f9a8b7e164b5`
  （rc4 的 `8dfc39f86b0b1965a2083d96ae9c95e1929998e767851f45d634c618c7980cf5`
  已随 FIX-R2-06 的 7 文件改动而改变）。
- 其余 **23 个源码文件未动**：逐文件比对 `d72dc3b` 与 `f7c2c89` 的 blob，
  23 个文件的 SHA-256 与 rc4 `RELEASE_MANIFEST.json` 所列逐项一致（已由
  FIX-R3-01 复核脚本验证，见 `REVIEW_INDEX.md` §11）。
- 每文件 SHA-256 与字节数均按 `git show f7c2c89:<路径> | sha256sum` /
  `wc -c` 实算；diff 为 `git diff d72dc3b f7c2c89 -- <路径>` 的完整输出，
  未截断、未改写。
- `REVIEW_PACK_01.md` / `REVIEW_PACK_02.md`（rc4 版，30 个 manifest 源码文件
  完整源码）仍为基包，本文件为增量：只审改动的 7 个文件，未动文件以基包
  与 rc4 manifest 为准。
- 验收结论来源：终审 R3 裁决 §2（`P035_FINAL_REVIEW_R3_VERDICT.md`，裁决
  全文在仓库外）——§2.1 Windows hook matcher 修复**接受**；§2.2 14 项测试
  侧调整**总体接受**；§2.3 Windows matcher 根因**CLOSED**；§3 Windows 真机
  验证 **437/0/1 接受**，rc4 的 16 个失败确认关闭。

## 2. 改动文件一览

| # | 路径 | SHA-256（f7c2c89） | 字节数 | + / − |
|---|---|---|---|---|
| 1 | `src/cli.ts` | `b887d49b6ef2fafca6597e27be5bbf89fc1cb465c61ed6af5099a7cee93a65f5` | 40664 | +14 / −5 |
| 2 | `tests/integration/cli.test.ts` | `4efa2ab3db69493e5beb0c0fee0b0cd2b8dd207d111920dac0ca0d8352e083a1` | 43508 | +74 / −6 |
| 3 | `tests/unit/analyzer.test.ts` | `7dde9628075f6c6a473b38e1bde34bb4b825ca3b4bca14dda459430fc3d2d1fe` | 25664 | +4 / −2 |
| 4 | `tests/unit/codex-adapter.test.ts` | `9af78120c4803a2d3d1350ba20aa2ceca96a7667ef54ba22d461c79775251411` | 27725 | +2 / −1 |
| 5 | `tests/unit/path-normalize.test.ts` | `c6921839d3d126339841343a3b4828967c7e0a0ccad7fac2729f7497d8bbf52f` | 11758 | +28 / −6 |
| 6 | `tests/unit/repo-root.test.ts` | `af34b38257f8d71980a4c3253667032b70cac578b39af248bd88cc44497cce49` | 15775 | +4 / −1 |
| 7 | `tests/unit/windows-paths.test.ts` | `9c126add990a83e9046a08c1a698589be7d111a579af5466d4fed70fd052d0de` | 9256 | +11 / −3 |

## 3. 文件 1：`src/cli.ts`（唯一的产品代码改动）

- SHA-256（f7c2c89）：`b887d49b6ef2fafca6597e27be5bbf89fc1cb465c61ed6af5099a7cee93a65f5`
- 字节数：40664
- 修改原因（FIX-R2-06）：`buildCodexHookCommand` 经 `quoteArg` 构造命令时把
  每个反斜杠都加倍，于是在 Windows 上安装的 hook 命令里出现
  `adapters\\codex.ts`（双反斜杠）；旧 `isRunScopeHookCommand` 只匹配正斜杠
  与单反斜杠两种拼写，认不出已安装的 Windows 条目，导致卸载删不掉、
  二次安装重复追加（Windows 422/16，失败 #2/#3）。新实现先把全部反斜杠
  连续段折叠为 `/` 再匹配，三种拼写归一；另补非字符串输入直接返回 false。
- 验收结果：R3 裁决 §2.1 **接受**——“这个修改准确解决了 Windows 命令路径
  识别问题……是一项合理的产品修复，不是单纯修改测试让它通过”；§2.3
  根因 **CLOSED**（双反斜杠识别失败已修复；第二次安装不再重复追加；
  卸载能够删除 RunScope 自己的条目；用户自己的 Hook 保留）。

```diff
diff --git a/src/cli.ts b/src/cli.ts
index 517a969..1a3a30e 100644
--- a/src/cli.ts
+++ b/src/cli.ts
@@ -374,15 +374,24 @@ export function buildCodexHookCommand(
  * The generated command always contains both `RUNSCOPE_STORE_DIR` and
  * an `adapters/codex` path; a user hook that merely mentions one of
  * those words is not treated as ours.
+ *
+ * Separator note (FIX-R2-06): `buildCodexHookCommand` builds the command
+ * through `quoteArg`, which doubles every backslash — so a command
+ * installed on Windows carries `adapters\\codex.ts` (two backslashes),
+ * while a hand-written one may carry one. Collapse every backslash run
+ * to `/` before matching, so all three spellings (forward slash, one
+ * backslash, two backslashes) resolve to the same canonical form.
+ * Without this, `removeRunScopeHooksConfig` cannot remove a
+ * Windows-installed entry and `mergeCodexHooksConfig` treats a second
+ * install as new (Windows 422/16, failures #2/#3).
  */
 export function isRunScopeHookCommand(command: unknown): boolean {
+  if (typeof command !== 'string') return false;
+  const normalized = command.replace(/\\+/g, '/');
   return (
-    typeof command === 'string' &&
     command.includes('RUNSCOPE_STORE_DIR') &&
-    (command.includes('adapters/codex.ts') ||
-      command.includes('adapters/codex.js') ||
-      command.includes('adapters\\codex.ts') ||
-      command.includes('adapters\\codex.js'))
+    (normalized.includes('adapters/codex.ts') ||
+      normalized.includes('adapters/codex.js'))
   );
 }
 
```

## 4. 文件 2：`tests/integration/cli.test.ts`

- SHA-256（f7c2c89）：`4efa2ab3db69493e5beb0c0fee0b0cd2b8dd207d111920dac0ca0d8352e083a1`
- 字节数：43508
- 修改原因（FIX-R2-06，14 项测试调整的一部分）：① 新增 Windows 形式
  matcher 覆盖：用真实 `buildCodexHookCommand` 生成双反斜杠 Windows 命令，
  验证 matcher、二次安装不重复、卸载可删除；② 信号退出码按平台分支：
  Windows 无信号，MSYS sh 死于原始 wait status 3840（15 << 8）而非 128+15，
  且不打印信号名、事件 `exit_code` 不为 null；③ `findLatestBackup` 在
  Windows 下用真实子目录构造反斜杠路径（POSIX 式构造在 Windows 上 dirname
  不存在，查到 null 之前就返回）；④ 既有 `adapters/codex.ts` 断言的正则放宽
  为 `adapters[/\\]+codex.ts`，容纳反斜杠拼写。
- 验收结果：R3 裁决 §2.2 **总体接受**——“调整有合理的平台依据：Windows 下
  信号退出码与 POSIX 不同……Windows 符号链接可能因权限而无法创建……没有
  发现通过修改预期结果掩盖新的产品代码错误”。

```diff
diff --git a/tests/integration/cli.test.ts b/tests/integration/cli.test.ts
index 82b3504..54dd4e4 100644
--- a/tests/integration/cli.test.ts
+++ b/tests/integration/cli.test.ts
@@ -59,7 +59,13 @@ import { fileURLToPath } from 'node:url';
 import { EVENT_SCHEMA, FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
 import type { RunScopeEvent } from '../../src/core/types.ts';
 import { makeCwdKey } from '../../src/core/path-normalize.ts';
-import { findLatestBackup } from '../../src/cli.ts';
+import {
+  buildCodexHookCommand,
+  findLatestBackup,
+  isRunScopeHookCommand,
+  mergeCodexHooksConfig,
+  removeRunScopeHooksConfig,
+} from '../../src/cli.ts';
 import { createDefaultConfig } from '../../src/store/config.ts';
 import { JsonlStore, resolveStoreDir } from '../../src/store/jsonl.ts';
 
@@ -287,10 +293,10 @@ test('install codex merges only RunScope entries, backs up the original, and is
   assert.ok(preBash);
   assert.equal(preBash.hooks.length, 2);
   assert.equal(preBash.hooks[0]?.command, 'my-own-hook --flag');
-  assert.match(preBash.hooks[1]?.command ?? '', /adapters\/codex\.ts/);
+  assert.match(preBash.hooks[1]?.command ?? '', /adapters[/\\]+codex\.ts/);
   assert.equal(merged.hooks['PreToolUse']?.length, 2); // OtherTool group kept
   assert.equal(merged.hooks['PostToolUse']?.length, 1);
-  assert.match(merged.hooks['PostToolUse']?.[0]?.hooks[0]?.command ?? '', /adapters\/codex\.ts/);
+  assert.match(merged.hooks['PostToolUse']?.[0]?.hooks[0]?.command ?? '', /adapters[/\\]+codex\.ts/);
 
   // Second install: idempotent — file byte-identical, no duplicate entries, no new backup.
   const beforeSecond = readFileSync(hooksPath, 'utf8');
@@ -303,6 +309,45 @@ test('install codex merges only RunScope entries, backs up the original, and is
     readdirSync(join(project, '.codex')).filter((n) => n.startsWith('hooks.json.runscope-bak-')).length,
     1,
   );
+
+  // Windows form (FIX-R2-06): `quoteArg` doubles every backslash, so a
+  // command installed on Windows carries `adapters\\codex.ts`. The
+  // matcher must recognise it — otherwise uninstall leaves the entries
+  // behind and a second install duplicates them (Windows 422/16, #2/#3).
+  // This block runs on every host: it builds the Windows spelling
+  // through the real `buildCodexHookCommand`, so Linux covers the
+  // matcher even though the CLI here only ever installs the POSIX form.
+  const winCommand = buildCodexHookCommand(
+    'C:\\work\\runscope\\src\\adapters\\codex.ts',
+    'C:\\Users\\sam\\AppData\\Local\\RunScope',
+  );
+  assert.match(winCommand, /adapters\\\\codex\.ts/);
+  assert.equal(isRunScopeHookCommand(winCommand), true);
+  assert.equal(
+    isRunScopeHookCommand(
+      'RUNSCOPE_STORE_DIR="C:\\Users\\sam" node "C:\\work\\adapters\\codex.ts"',
+    ),
+    true,
+    'single-backslash hand-written form',
+  );
+  assert.equal(isRunScopeHookCommand('my-own-hook --flag'), false);
+  assert.equal(isRunScopeHookCommand('RUNSCOPE_STORE_DIR=x node other.js'), false);
+  const winConfig = {
+    hooks: {
+      PreToolUse: [
+        { matcher: 'Bash', hooks: [{ command: winCommand, timeout: 10, type: 'command' }] },
+      ],
+      PostToolUse: [
+        { matcher: 'Bash', hooks: [{ command: winCommand, timeout: 10, type: 'command' }] },
+      ],
+    },
+  };
+  const remerge = mergeCodexHooksConfig(winConfig, winCommand);
+  assert.equal(remerge.changed, false, 'second install must not duplicate a Windows-form entry');
+  assert.equal(remerge.alreadyInstalled, true);
+  const removed = removeRunScopeHooksConfig(winConfig);
+  assert.equal(removed.changed, true, 'uninstall must remove Windows-form entries');
+  assert.deepEqual(removed.config['hooks'], { PreToolUse: [], PostToolUse: [] });
 });
 
 test('install codex on a fresh project creates hooks.json; uninstall removes only RunScope entries and --restore brings back the backup', async (t) => {
@@ -758,12 +803,22 @@ test('exec killed by a signal returns 128+signo, names the signal, and records t
   const { store, project } = tempDirs(t);
   await runCli(['init'], { storeDir: store });
   const killed = runCli(['exec', '--cwd', project, '--', 'sh', '-c', 'kill -TERM $$'], { storeDir: store });
-  assert.equal(killed.status, 143, `expected 128+15 for SIGTERM, stderr: ${killed.stderr}`);
-  assert.match(killed.stderr, /SIGTERM/);
+  if (process.platform === 'win32') {
+    // Windows has no signals: the MSYS sh dies with the raw wait status
+    // 3840 (15 << 8), not 128+15, and no signal name is printed — the
+    // CLI records exit_code 3840. Only the platform behaviour is
+    // asserted here: the command failed, and the start was recorded.
+    assert.notEqual(killed.status, 0);
+  } else {
+    assert.equal(killed.status, 143, `expected 128+15 for SIGTERM, stderr: ${killed.stderr}`);
+    assert.match(killed.stderr, /SIGTERM/);
+  }
   assert.equal(killed.stderr.includes('command not found'), false, killed.stderr);
   const events = (await new JsonlStore(store).readEvents()).records;
   assert.equal(events.length, 1, 'a started-then-signalled command must still be recorded');
-  assert.equal(events[0]?.exit_code, null);
+  if (process.platform !== 'win32') {
+    assert.equal(events[0]?.exit_code, null);
+  }
   assert.equal(typeof events[0]?.os_pid, 'number');
   assert.ok((events[0]?.os_pid ?? 0) > 0, 'os_pid must be the real child PID');
   assert.notEqual(events[0]?.os_pid, process.pid);
@@ -823,6 +878,19 @@ test('Windows path logic via platform options: store dir and cwd key', () => {
 test('findLatestBackup: backslash separators in the path still yield the right basename (F-01)', async (t) => {
   const { store } = tempDirs(t);
   const backupName = 'hooks.json.runscope-bak-20261130000000';
+  if (process.platform === 'win32') {
+    // On Windows the joined path's dirname must really exist: build the
+    // backslash-separated path under a real subdirectory and put the
+    // backup there. (The POSIX construction below puts the backslashes
+    // in a single filename, whose dirname does not exist on Windows,
+    // so the lookup returns null before the basename split is reached.)
+    const weirdDir = join(store, 'weird', 'path');
+    mkdirSync(weirdDir, { recursive: true });
+    writeFileSync(join(weirdDir, backupName), '{}');
+    const found = await findLatestBackup(join(weirdDir, 'hooks.json'));
+    assert.equal(found, join(weirdDir, backupName));
+    return;
+  }
   writeFileSync(join(store, backupName), '{}');
   // A Windows-style path whose directory part is a real POSIX dir: the
   // pre-fix `split('/')` basename is the whole `weird\path\hooks.json`
```

## 5. 文件 3：`tests/unit/analyzer.test.ts`

- SHA-256（f7c2c89）：`7dde9628075f6c6a473b38e1bde34bb4b825ca3b4bca14dda459430fc3d2d1fe`
- 字节数：25664
- 修改原因（FIX-R2-06）：`workspaceRoot` 覆盖用例用 POSIX 夹具路径；win32
  宿主会按盘符规则重 key 这些路径，锚点比较走偏。显式 pin `platform: 'posix'`，
  使夹具语义与宿主无关。
- 验收结果：R3 裁决 §2.2 **总体接受**（见 §4 验收引文）。

```diff
diff --git a/tests/unit/analyzer.test.ts b/tests/unit/analyzer.test.ts
index 61c7e89..5d86a8b 100644
--- a/tests/unit/analyzer.test.ts
+++ b/tests/unit/analyzer.test.ts
@@ -264,13 +264,15 @@ test('explicit workspaceRoot overrides the per-session anchor', () => {
     ev({ timestamp: at(0), cwd: '/work/elsewhere', cwd_key: '/work/elsewhere' }),
     ev({ timestamp: at(10), cwd: '/work/root', cwd_key: '/work/root' }),
   ];
-  const result = analyzeEvents(events, { workspaceRoot: '/work/root' });
+  // POSIX fixture paths: pin the platform, or a win32 host re-keys them
+  // (drive-letter handling) and the anchor comparison goes SIBLING.
+  const result = analyzeEvents(events, { workspaceRoot: '/work/root', platform: 'posix' });
   assert.deepEqual(
     result.transitions.map((t) => t.transition),
     ['ANCHOR_RETURN'],
   );
   // Without the option the same pair is just a sibling move.
-  const plain = analyzeEvents(events);
+  const plain = analyzeEvents(events, { platform: 'posix' });
   assert.deepEqual(
     plain.transitions.map((t) => t.transition),
     ['SIBLING'],
```

## 6. 文件 4：`tests/unit/codex-adapter.test.ts`

- SHA-256（f7c2c89）：`9af78120c4803a2d3d1350ba20aa2ceca96a7667ef54ba22d461c79775251411`
- 字节数：27725
- 修改原因（FIX-R2-06，F-11）：`cwd_key` 在 win32 上大小写折叠，展示路径
  `cwd` 不折叠；断言按宿主平台取期望值。
- 验收结果：R3 裁决 §2.2 **总体接受**——“Windows 的 cwd_key 应大小写折叠，
  但展示路径不应被折叠”。

```diff
diff --git a/tests/unit/codex-adapter.test.ts b/tests/unit/codex-adapter.test.ts
index ee07c35..36cc82c 100644
--- a/tests/unit/codex-adapter.test.ts
+++ b/tests/unit/codex-adapter.test.ts
@@ -165,7 +165,8 @@ test('PreToolUse Bash pwd -> exact-session event, cwd + repo root resolved', ()
     assert.equal(e.session_quality, 'exact');
     assert.equal(e.tool_call_id, 'call_synth_t008_001');
     assert.equal(e.cwd, gitDir);
-    assert.equal(e.cwd_key, gitDir);
+    // F-11: only the key is case-folded on win32, never the display path.
+    assert.equal(e.cwd_key, process.platform === 'win32' ? gitDir.toLowerCase() : gitDir);
     assert.equal(e.cwd_status, 'resolved');
     assert.equal(e.repo_root, gitDir);
     assert.equal(e.repo_root_status, 'found');
```

## 7. 文件 5：`tests/unit/path-normalize.test.ts`

- SHA-256（f7c2c89）：`c6921839d3d126339841343a3b4828967c7e0a0ccad7fac2729f7497d8bbf52f`
- 字节数：11758
- 修改原因（FIX-R2-06）：① `resolveCwd` 的 `cwd_key` 断言按宿主平台取期望
  值（F-11 大小写折叠）；② symlink 用例：Windows 无开发者模式/未提权时
  `symlinkSync` 报 EPERM/EACCES，改为设计内 `t.skip()`（整用例跳过，含
  symlink-loop 半段）——这是 Windows 真机 437/0/1 中唯一跳过项的来源，
  Windows 符号链接解析仍标记为未验证（见 `LIMITATIONS.md` §5）；③ 相对
  Windows 路径无 baseDir 时：win32 宿主按 `process.cwd()` 解析（状态
  `missing`），POSIX 宿主仍为 null / `invalid`。
- 验收结果：R3 裁决 §2.2 **总体接受**——“Windows 符号链接可能因权限而无法
  创建”；§3 接受唯一跳过项为设计内跳过，“不要求为了凑满 438 强制修改系统
  权限；Windows 真机符号链接解析仍应标记为未验证”。

```diff
diff --git a/tests/unit/path-normalize.test.ts b/tests/unit/path-normalize.test.ts
index 22f97c7..fd51a6c 100644
--- a/tests/unit/path-normalize.test.ts
+++ b/tests/unit/path-normalize.test.ts
@@ -52,7 +52,9 @@ test('resolveCwd: absolute existing directory resolves, key equals path (POSIX,
   const out = resolveCwd(sub);
   assert.equal(out.cwd_status, 'resolved');
   assert.equal(out.cwd, sub);
-  assert.equal(out.cwd_key, sub);
+  // F-11: on a win32 host the key is case-folded (the display path is
+  // not); on POSIX the key equals the path exactly.
+  assert.equal(out.cwd_key, process.platform === 'win32' ? sub.toLowerCase() : sub);
 });
 
 test('resolveCwd: relative path resolves against baseDir; "." resolves to baseDir', (t) => {
@@ -69,7 +71,18 @@ test('resolveCwd: symlink to a directory resolves to its real target', (t) => {
   const real = join(root, 'real');
   mkdirSync(join(real, 'deep'), { recursive: true });
   const link = join(root, 'link');
-  symlinkSync(real, link);
+  try {
+    symlinkSync(real, link);
+  } catch (error) {
+    // Windows without Developer Mode / elevation cannot create symlinks
+    // (EPERM). The whole test — including the symlink-loop half below —
+    // needs that privilege, so skip it there instead of failing.
+    if ((error as NodeJS.ErrnoException).code === 'EPERM' || (error as NodeJS.ErrnoException).code === 'EACCES') {
+      t.skip('creating symlinks needs a privilege this host does not grant');
+      return;
+    }
+    throw error;
+  }
   const out = resolveCwd(join(link, 'deep'));
   assert.equal(out.cwd_status, 'resolved');
   assert.equal(out.cwd, join(real, 'deep'));
@@ -184,10 +197,19 @@ test('resolveDisplayPath: UNC absolute path normalizes; relative Windows path ne
     resolveDisplayPath('proj\\sub', { platform: 'win32', baseDir: 'C:\\work' }),
     'C:\\work\\proj\\sub',
   );
-  // Relative Windows path with no baseDir on a POSIX host: cannot resolve
-  // without guessing -> null (invalid at the resolveCwd level).
-  assert.equal(resolveDisplayPath('proj\\sub', { platform: 'win32' }), null);
-  assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'invalid');
+  // Relative Windows path with no baseDir: on a win32 host it resolves
+  // against process.cwd(); on a POSIX host there is nothing to resolve
+  // against without guessing -> null (invalid at the resolveCwd level).
+  if (process.platform === 'win32') {
+    assert.equal(
+      resolveDisplayPath('proj\\sub', { platform: 'win32' }),
+      join(process.cwd(), 'proj', 'sub'),
+    );
+    assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'missing');
+  } else {
+    assert.equal(resolveDisplayPath('proj\\sub', { platform: 'win32' }), null);
+    assert.equal(resolveCwd('proj\\sub', { platform: 'win32' }).cwd_status, 'invalid');
+  }
   assert.equal(resolveDisplayPath('', { platform: 'win32' }), null);
   assert.equal(resolveDisplayPath('C:\\a\0b', { platform: 'win32' }), null);
 });
```

## 8. 文件 6：`tests/unit/repo-root.test.ts`

- SHA-256（f7c2c89）：`af34b38257f8d71980a4c3253667032b70cac578b39af248bd88cc44497cce49`
- 字节数：15775
- 修改原因（FIX-R2-06）：测试 oracle `gitTopLevel` 直接取 `git rev-parse
  --show-toplevel` 的输出；git 在 Windows 上也打印正斜杠，需归一化为宿主
  分隔符后再与 `path.join` 拼出的路径比较。
- 验收结果：R3 裁决 §2.2 **总体接受**——“Git 输出路径与 path.join() 的分隔
  符需要统一”。

```diff
diff --git a/tests/unit/repo-root.test.ts b/tests/unit/repo-root.test.ts
index 82c6299..710ecad 100644
--- a/tests/unit/repo-root.test.ts
+++ b/tests/unit/repo-root.test.ts
@@ -49,9 +49,12 @@ function git(cwd: string, ...args: string[]): string {
 /** Test oracle: git's own answer, or null when git refuses (not a worktree). */
 function gitTopLevel(cwd: string): string | null {
   try {
-    return execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
+    const out = execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
       encoding: 'utf8',
     }).trim();
+    // git prints forward slashes even on Windows; normalize to the host
+    // separator before comparing with paths built by path.join.
+    return process.platform === 'win32' ? out.replace(/\//g, '\\') : out;
   } catch {
     return null;
   }
```

## 9. 文件 7：`tests/unit/windows-paths.test.ts`

- SHA-256（f7c2c89）：`9c126add990a83e9046a08c1a698589be7d111a579af5466d4fed70fd052d0de`
- 字节数：9256
- 修改原因（FIX-R2-06，F-01）：`writeFileAtomic` 与 `saveConfigFile` 用例原
  在 POSIX 上用字面量目录名 `C:\Users\sam\RunScope` 演练反斜杠切分；在
  Windows 上该 `join()` 拼出非法嵌套路径，`mkdir` 本身先抛错，产品还没跑。
  Windows 下改用真实子目录，目标仍带盘符，F-01 切分逻辑的覆盖点不变。
- 验收结果：R3 裁决 §2.2 **总体接受**——“使用真实子目录避免构造 Windows
  非法路径”；§3 确认 F-01 的原子写和路径处理回归通过。

```diff
diff --git a/tests/unit/windows-paths.test.ts b/tests/unit/windows-paths.test.ts
index c628069..66e2abd 100644
--- a/tests/unit/windows-paths.test.ts
+++ b/tests/unit/windows-paths.test.ts
@@ -95,8 +95,13 @@ test('splitAtomicTarget: drive-letter, UNC, POSIX and bare targets (F-01)', () =
 
 test('writeFileAtomic: Windows drive-letter target writes and leaves no tmp residue (F-01)', async (t) => {
   const dir = await tempDir(t);
-  // Literal POSIX directory named `C:\Users\sam\RunScope`.
-  const winDir = join(dir, 'C:\\Users\\sam\\RunScope');
+  // On POSIX a literal directory named `C:\Users\sam\RunScope` exercises
+  // the backslash split; on Windows that join() spells an invalid nested
+  // path (the mkdir itself throws before the product runs), so use a
+  // real subdirectory — the target still carries a drive letter, which
+  // is what the F-01 split logic is about.
+  const winDir =
+    process.platform === 'win32' ? join(dir, 'RunScope') : join(dir, 'C:\\Users\\sam\\RunScope');
   await mkdir(winDir, { recursive: true });
   const target = join(winDir, 'config.json');
   await writeFileAtomic(target, '{"a":1}\n');
@@ -125,7 +130,10 @@ test('saveConfigFile: Windows-style dir round-trips (F-01 regression)', async (t
   // Regression guard only: on Linux the POSIX join() masks the F-01
   // bug for this path (the final separator is '/'), so this passes
   // pre-fix too; the splitAtomicTarget test is the F-01 guard.
-  const winDir = join(dir, 'C:\\Users\\sam\\RunScope');
+  // On Windows the literal `C:\Users\...` join spells an invalid nested
+  // path, so use a real subdirectory (still a drive-letter target).
+  const winDir =
+    process.platform === 'win32' ? join(dir, 'RunScope') : join(dir, 'C:\\Users\\sam\\RunScope');
   await saveConfigFile(winDir, { ...createDefaultConfig(), retention_days: 7 });
   assert.equal(await readFile(configPath(winDir), 'utf8').then((s) => JSON.parse(s).retention_days), 7);
   assert.equal((await loadConfigFile(winDir)).config.retention_days, 7);
```

## 10. 未动文件与复核结论

- 其余 23 个源码文件（30 个 manifest 源码文件 − 上述 7 个）在 `d72dc3b`
  与 `f7c2c89` 之间逐字节未动，SHA-256 与 rc4 `RELEASE_MANIFEST.json`
  所列逐项一致（FIX-R3-01 复核，见 §1）。
- Linux 门禁（FIX-R3-01，rc5 内容冻结 `f7c2c89`，Node v24.22.1）：
  `npm test` **438/438**，typecheck / build / `npm ci` 均 exit 0；warm
  capture p95 **1.694 ms**（n=2000，阈值 < 10 ms）；隐私六字段重扫样本
  0 命中。日志 `evidence/verify/fix-r3-01-rc5-*.log`。
- Windows 真机（rc5，本机两轮，独立核验 PASS）：**437 通过 / 0 失败 /
  1 跳过（设计内）**；rc4 的 16 个失败全部关闭；唯一跳过项为 symlink 用例
  （§7），Windows 符号链接解析仍为未验证。
- 本增量包 + `REVIEW_PACK_01.md` / `REVIEW_PACK_02.md`（rc4 基包）即为
  R4 的完整源码审查材料；R3 已接受的产品结论（§1）不再重审。
