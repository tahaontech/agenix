# SSR evaluation: TanStack Start

## Decision

**Chosen SSR integration: [TanStack Start](https://tanstack.com/start) (v1.170.0)** —
the official SSR-capable meta-framework built on **TanStack Router** + **Vite 8**

- **React 19**. **No custom React SSR engine is implemented.** Milestone 3 ships
  a client-rendered SPA on TanStack Router + Vite production builds; SSR is
  provided by adopting TanStack Start rather than building rendering ourselves.

## What TanStack Start provides (existing integration)

- **Server-side rendering** + streaming, built on TanStack Router + Vite.
- **React Server Functions / server routes**; **full-stack type safety** sharing
  contracts with the server.
- **Vite 8** dev server + production build; **dev proxy**.
- **Framework integration**, not a hand-rolled SSR engine.

## Runtime compatibility

| Runtime            | Status                                                                |
| ------------------ | --------------------------------------------------------------------- |
| **Node.js 26 LTS** | Supported target (Node SSR server).                                   |
| **Bun 1.4**        | Supported target (Bun serves `fetch`; TanStack Start can run on Bun). |
| **Edge / workers** | `fetch`-style output is portable (not required for M3).               |

Our framework stays **runtime-neutral** (`@agenix/frontend`, contracts,
`@agenix/http-client`); only `@agenix/backend-hono` + runtime adapters are
runtime-specific. **`@agenix/frontend-*` never imports backend
implementation.** Backend runs on Node 26 or Bun 1.4
(`@agenix/backend-hono` + `@agenix/runtime-node` / `@agenix/runtime-bun`).

## Why not implement custom SSR

Requirement + correctness: SSR hydration, streaming, server functions, and
router/data integration are hard; TanStack Start is an existing maintained
integration. We **evaluate + document + don't reinvent**. M3 example uses SPA +
TanStack Router + `@agenix/backend-hono`, production `vite build`, no custom
React SSR. Adopting TanStack Start is a follow-up integration on top of
`@agenix/frontend-tanstack`.

## Environment separation

SSR servers may read server-only env; **server-only values are never exposed to
frontend bundles** (`@agenix/frontend` `splitPublicEnv`, Vite `envPrefix`
`VITE_*`/`PUBLIC_*`; backend secrets stay server-side).
