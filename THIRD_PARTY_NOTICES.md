# Third-Party Notices — RunScope 0.1.0

RunScope's own code is licensed under the MIT License; see `LICENSE`
(`Copyright (c) 2026 RunScope contributors`). This file lists every
third-party package in the project's dependency tree, as required by
PROJECT_BOOK.md v1.0.0 §10 item 10 ("自有代码采用 MIT；依赖需核对许可证
并生成 `THIRD_PARTY_NOTICES.md`").

## How this list was built

- Enumerated from `package-lock.json` (lockfileVersion 3), which is the
  authoritative record of the dependency tree. Every entry under
  `packages` other than the root package itself is listed below — there
  are no others.
- Each name, version and license was checked against two independent
  sources: the `license` field in `package-lock.json` and the `license`
  field plus the bundled `LICENSE` file in the installed copy under
  `node_modules/<package>/`. Both sources agree for every entry.
- RunScope has **no runtime dependencies** (`"runtime": []` in
  `RELEASE_MANIFEST.json`). All three packages below are development-only
  (build-time / type-checking) dependencies; none of them is shipped in
  the RunScope distribution or executed at RunScope runtime.

## Dependencies

### 1. TypeScript — 5.9.3 — Apache License 2.0

- Package: `typescript`
- Version: `5.9.3`
- License: `Apache-2.0`
- Role: direct devDependency (declared in `package.json`).
- Author: Microsoft Corp.
- Homepage: https://www.typescriptlang.org/
- Resolved from: https://registry.npmjs.org/typescript/-/typescript-5.9.3.tgz
- License source: `node_modules/typescript/LICENSE.txt` (Apache License,
  Version 2.0, January 2004; 9,197 bytes; SHA-256
  `a7d00bfd54525bc694b6e32f64c7ebcf5e6b7ae3657be5cc12767bce74654a47`).
  The full Apache License 2.0 text is reproduced in that file; it is not
  repeated here.

### 2. @types/node — 24.19.4 — MIT

- Package: `@types/node`
- Version: `24.19.4`
- License: `MIT`
- Role: direct devDependency (declared in `package.json`).
- Homepage: https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node
- Resolved from: https://registry.npmjs.org/@types/node/-/node-24.19.4.tgz
- License source: `node_modules/@types/node/LICENSE` (1,141 bytes;
  SHA-256 `c2cfccb812fe482101a8f04597dfc5a9991a6b2748266c47ac91b6a5aae15383`).
  Copyright notice in that file: `Copyright (c) Microsoft Corporation.`
  The full MIT License text is reproduced in that file; it is not
  repeated here.

### 3. undici-types — 7.24.6 — MIT

- Package: `undici-types`
- Version: `7.24.6`
- License: `MIT`
- Role: indirect (transitive) dependency, required by `@types/node`
  (`"undici-types": ">=7.24.0 <7.24.7"` in the lockfile). It is not
  declared directly in `package.json`.
- Homepage: https://undici.nodejs.org
- Resolved from: https://registry.npmjs.org/undici-types/-/undici-types-7.24.6.tgz
- License source: `node_modules/undici-types/LICENSE` (1,090 bytes;
  SHA-256 `a6db8096b2707bc0102d256917d4d33f298ba36d8c3f25de067a2b5bb379db27`).
  Copyright notice in that file:
  `Copyright (c) Matteo Collina and Undici contributors`
  The full MIT License text is reproduced in that file; it is not
  repeated here.

## Completeness statement

At the time this file was written (FIX-R1-04, 2026-11-30), the complete
dependency tree in `package-lock.json` consisted of exactly the three
packages above and no others. If a dependency is added, removed or
upgraded, this file must be updated in the same change and re-checked
against the lockfile and the installed `LICENSE` files.
