# Package Dependency Boundaries

## Principles

- **Acyclic.** No package may (transitively) depend on itself.
- **Declared only.** A package may only import what it lists in `package.json`
  (`dependencies` for runtime, not `devDependencies` for shipped code).
- **Public exports only.** Cross-package imports use the package name and a
  public `exports` entry. Never import internal source paths
  (`@agenix/x/src/...`, `@agenix/x/dist/internal/...`) or unlisted
  subpaths. `@agenix/x/package.json` is exported.
- **Runtime isolation.** Runtime-neutral packages must not import `node:*`,
  `bun`, `bun:*`, Node core modules, or reference Node/Bun globals. Only
  `@agenix/runtime-node` / `@agenix/runtime-bun` may.
- **One runtime per adapter.** Node and Bun adapters are separate packages with
  identical public interfaces; neither depends on the other.

## Allowed graph

| Package                | May depend on (`@agenix/*`)                    |
| ---------------------- | ---------------------------------------------- |
| `@agenix/core`         | —                                              |
| `@agenix/di`           | —                                              |
| `@agenix/diagnostics`  | —                                              |
| `@agenix/config`       | —                                              |
| `@agenix/application`  | `core`, `di`, `diagnostics`, `config`          |
| `@agenix/runtime-node` | `core`                                         |
| `@agenix/runtime-bun`  | `core`                                         |
| `@agenix/cli`          | `core`, `application`, `config`, `diagnostics` |

## Enforcement

`pnpm boundaries` runs **dependency-cruiser** with rules in
[.dependency-cruiser.cjs](../.dependency-cruiser.cjs):

- `no-circular`
- `no-unresolvable`
- `not-to-unlisted`
- `not-to-dev-dependencies`
- `no-internal-cross-package`
- `no-runtime-specific-in-neutral` (+ builtins)
- per-package `boundary-*` allowed-dependency rules
- `no-orphans` (warn)

Package **shape** is validated separately: `pnpm package:validate` runs
**publint** + **@arethetypeswrong/cli** on every package's built output, and
`@arethetypeswrong` checks ESM + declaration resolution.

## Milestone 3 packages

| Package                                          | May depend on                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| @agenix/contracts                                | (nothing @agenix/*); zod, @standard-schema/spec                         |
| @agenix/backend                                  | contracts, di, diagnostics; **neutral**                                 |
| @agenix/backend-hono                             | pplication, ackend, contracts, di, diagnostics, hono, @hono/node-server |
| @agenix/http-client                              | contracts; **neutral**                                                  |
| @agenix/frontend                                 | (nothing @agenix/*); **neutral**                                        |
| @agenix/frontend-react                           | rontend,                                                                |
| eact,                                            |
| eact-dom,                                        |
| eact-hook-form, @hookform/resolvers, @radix-ui/* |
| @agenix/frontend-vite                            | rontend, ite                                                            |
| @agenix/frontend-tanstack                        | rontend, @tanstack/*                                                    |

**
o-frontend-to-backend:** @agenix/frontend* cannot import
@agenix/backend / @agenix/backend-hono; share only
@agenix/contracts. No server-only env in frontend bundles.
