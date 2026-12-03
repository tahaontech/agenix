# @agenix/storage

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 5: production application services. Integrates existing open-source libraries; no reinvented auth/queues/Redis/logging/email/storage. Preserves M1–M4 + no `any` + no creds to agent + no hidden global mutable state + transport/business separated.

  @agenix/auth (**Better Auth 1.7**): `createAuth`, `authHandler`, `getSession`, `AuthInstance`, `AuthConfig`, **session + OAuth**, `emailAndPassword`, **secure session defaults** (httpOnly/secure/sameSite/path/expiresIn/updateAge), **CSRF**, **secure cookies**, **rate limiting**, secrets server-side. Injectable. (Pair protected routes + `@agenix/authorization`.)
  @agenix/authorization (**CASL `@casl/ability`**): `defineAbilitiesFor`, `checkPermission`, `hasRole`, `assertCan`, `UnauthorizedError`, `RoleDefinition`, explicit permission checks, role+permission.
  @agenix/cache (**ioredis 6**): `RedisCache`, `MemoryCache`, `cached`, `Cache`. **Redis not mandatory for SQLite dev.**
  @agenix/queue (**BullMQ 6**): `createQueue`, `addJob`, `createWorker`, `moveToDeadLetter`, `NoopQueue`, `JobPolicy`. **retry / timeout / dead-letter** (`attempts`, backoff, `removeOnComplete/Fail`, DLQ; default attempts 3 exponential). `Job`/`Queue`/`Worker`. Transport/business separated.
  @agenix/workers: `WorkerRegistry`, `register`, `registerFromModule` (**reuses `@agenix/application` `ModuleDefinition`**), **`ProcessMode` API-only vs separately deployed worker**, `isWorkerProcess`, **graceful `close`**. Same app modules; no duplicated logic.
  @agenix/events: `EventBus` `on/once/publish/emit`, `defineEvent`, `EventDefinition`. No hidden global.
  @agenix/scheduler: `Scheduler`, `schedule`, `scheduleCleanup`, cron/interval, BullMQ `upsertJobScheduler`, in-process, graceful `close`. **Scheduled cleanup**.
  @agenix/realtime (**`ws` 8** Node + Bun): `createWebSocketServer` (lifecycle + broadcast + close + noServer), `NotificationPublisher`. **WebSocket lifecycle + notification**. Transport/business separated.
  @agenix/storage (**AWS SDK S3 `@aws-sdk/client-s3` + Nodemailer 10**): `S3Storage` (S3-compatible; endpoint/forcePathStyle/region; server-side creds; `put/get/delete/healthCheck`), `Storage`, **`validateUpload` file upload validation**, `NodemailerProvider`, `EmailProvider`, `EmailJob`, `sendEmailJob`. **Email providers + email job**.
  @agenix/observability (**Pino 10 + OpenTelemetry `@opentelemetry/api`/`sdk-node`/`sdk-metrics`**): `secretSafeLogger`, `redactForLog`, `SECRET_LOG_KEYS`, `getTracer`, `getMeter`, `traced`, `SpanStatusCode`, `checkHealth`, `healthEndpoint`, `readinessEndpoint`, `livenessEndpoint`, `HealthReport`. **Structured + secret-safe logging; traces + metrics; health + readiness endpoints.**

  Example `examples/production`: registration/login, protected routes, role-based access, email job, background worker, scheduled cleanup, Redis cache, S3 upload, WebSocket notification; tests (concurrent requests, worker retries, unauthorized, session expiration, shutdown, Node/Bun).

  Docs `docs/production-services.md`, `docs/deployment.md`. Operational + deployment examples. **Graceful shutdown. Retry/timeout/dead-letter. Secure session/CSRF/cookies/permissions/rate-limiting/upload-validation/secret-safe-logging.** No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/diagnostics@1.0.0
  - @agenix/di@1.0.0
  - @agenix/database@1.0.0
