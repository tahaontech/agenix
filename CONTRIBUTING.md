# Contributing

Thanks for contributing! This is **Milestone 1**: repository foundation. No
application features are in scope yet.

## Prerequisites

- **pnpm** `12.14.0` (enabled via Corepack: `corepack enable`). The exact version
  is pinned in `packageManager`.
- **Node.js** `>=26.0.0` (Node.js 26 LTS) **or** **Bun** `1.4.x`.
- A clean checkout; install with `pnpm install` (uses the committed
  `pnpm-lock.yaml`; CI uses `--frozen-lockfile`).

## Common commands

```sh
pnpm install          # install workspace deps, generate/verify lockfile
pnpm build            # turbo run build (dependency-aware, cached)
pnpm typecheck        # turbo run typecheck (strict TypeScript 7)
pnpm lint             # turbo run lint (ESLint 10 + typescript-eslint)
pnpm test             # turbo run test (Vitest)
pnpm check            # build + typecheck + lint + test
pnpm format           # prettier --write .
pnpm format:check     # prettier --check .
pnpm boundaries       # dependency-cruiser package boundary validation
pnpm package:validate # publint + arethetypeswrong for every package
pnpm smoke            # shared runtime smoke test on Node.js and Bun
```

Run the smoke test on both runtimes individually:

```sh
pnpm smoke:node
pnpm smoke:bun   # requires Bun 1.4
```

## Repository layout

See [docs/architecture.md](./docs/architecture.md) and
[docs/package-boundaries.md](./docs/package-boundaries.md).

- `packages/*` — published `@agenix/*` packages.
- `tools/*` — shared, private config packages (`@agenix/tsconfig`,
  `@agenix/eslint-config`, `@agenix/prettier-config`,
  `@agenix/vitest-config`).
- `tests/*` — cross-package tests (e.g. `tests/smoke`).

## Dependency boundaries

- A package may only import what it declares in `package.json`.
- Cross-package imports use the package name and public `exports`; never
  internal source paths (`@agenix/x/src/...`, `@agenix/x/dist/internal/...`).
- Runtime-neutral packages (`@agenix/core`, `@agenix/di`,
  `@agenix/diagnostics`, `@agenix/config`, `@agenix/application`)
  must not import Node.js or Bun APIs; runtime-specific code lives only in
  `@agenix/runtime-node` / `@agenix/runtime-bun`.
- No circular dependencies. `pnpm boundaries` enforces all of the above.
- Keep framework-neutral packages free of runtime-specific imports.

## TypeScript

TypeScript **7 stable**, `strict`, `exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, ESM-first.
**Do not use `any`.** If an exception is truly required, justify it inline with
a comment and isolate it. `typescript-eslint` runs type-aware rules; it uses the
official `@typescript/typescript6` compatibility API while `tsc` uses
TypeScript 7 (see
https://github.com/typescript-eslint/typescript-eslint/issues/10940).

## Versioning

We use [Changesets](https://github.com/changesets/changesets) for independent
package versioning. Every user-facing change needs a changeset:

```sh
pnpm changeset
```

Pick affected `@agenix/*` packages and bump type (`major` / `minor` /
`patch`), and write a short summary. Commit the generated `.changeset/*.md`.

## Commits & PRs

- Keep PRs focused; ensure `pnpm check && pnpm boundaries && pnpm package:validate`
  passes locally and CI is green.
- Follow the existing code style; `pnpm format`.
- Be a good citizen: see [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities privately per [SECURITY.md](./SECURITY.md).
