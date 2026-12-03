# Getting started

## Requirements

Node 26 (or Bun 1.4). **pnpm** (primary) or **Bun** as package-manager workflow. `corepack enable`.

## Create a project (clean directory)

```sh
mkdir my-app && cd my-app
pnpm dlx @agenix/cli init --name my-app --template fullstack --non-interactive
# or: bunx @agenix/cli init ...
pnpm install        # or: bun install
```

**Interactive + non-interactive.** `--json`. Runtime `node|bun`.

## Develop

```sh
pnpm dev            # coordinated backend+frontend, hot reload; Node/Bun
pnpm dev --runtime bun
```

## Sample module + migration + tests + security + build + production

```sh
framework generate module users --name users
agenix db migrate
pnpm test           # Vitest + Playwright; affected
framework security scan --mode audit-only
pnpm build          # reproducible production
pnpm start
```

`framework` = `@agenix/cli`. **`--json`.**

## package managers

pnpm (`pnpm install`, `pnpm dlx`) + Bun (`bun install`, `bunx`). Both tested. No secrets bundled. `@agenix/runtime-node` + `@agenix/runtime-bun`.
