# @agenix/backend-hono

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 3: full-stack HTTP + React frontend foundation. Preserves M1/M2 engine.

  Backend (`@agenix/backend` + `@agenix/backend-hono`, Hono):

  - HTTP application registration on `@agenix/application`; `defineRoute`, `defineController`; `HttpApplication`.
  - Typed params/query/headers/body; global (`setGlobalValidation`) + route validation; Zod + Standard Schema.
  - Middleware registration + ordering; `use`, `useAuthentication`; centralized `setErrorHandler`; `HttpError` family; `ValidationError`/`ResponseValidationError`.
  - request-scoped DI (`ctx.request.scope`, Awilix child scope, disposed); graceful `listen`/`close`; `HttpServer`; Node (`@hono/node-server`) + Bun (`Bun.serve` + `fetch`).
  - OpenAPI 3.1 generation.

  `@agenix/contracts`: Zod + `@standard-schema/spec`; `defineContract`, `RouteContract`, `RequestOf`, `ResponseOf`, `validateSchema`, `InferInput/InferOutput`. Shared server+client; no backend impl.

  `@agenix/http-client`: typed `createApiClient`, `ApiError`, `InvalidResponseError`; synced to contracts; global `fetch` (Node+Bun).

  Frontend (React 19.3 + Vite 8 + TanStack Router/Query + RHF + Zod + Tailwind + Radix):

  - `@agenix/frontend`: `defineFrontendApp`, `defineFrontendRoute`, env separation (server-only never exposed).
  - `@agenix/frontend-react`, `@agenix/frontend-vite` (proxy `/api`, `envPrefix`, prod build), `@agenix/frontend-tanstack`.
  - Frontend cannot import backend implementation (boundary).

  SSR: TanStack Start evaluated + documented (`docs/ssr-evaluation.md`); no custom React SSR.

  Example: `examples/fullstack` Users CRUD API + React list + create/edit + validation + API error handling + type-safe client; Node + Bun backend; dev proxy; production `vite build`; **Playwright e2e**.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/application@1.0.0
  - @agenix/diagnostics@1.0.0
  - @agenix/di@1.0.0
  - @agenix/contracts@1.0.0
  - @agenix/backend@1.0.0
