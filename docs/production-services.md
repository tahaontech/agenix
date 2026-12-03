# Production application services (Milestone 5)

Integrates **existing open-source libraries**. No reinvented authentication, queues, Redis, logging, email, or object storage. Services are **injectable**; **no hidden global mutable state**; **transport separated from business logic**.

| Package                 | Library                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| `@agenix/auth`          | **Better Auth** (`better-auth`)                                       |
| `@agenix/authorization` | **CASL** (`@casl/ability`)                                            |
| `@agenix/cache`         | **ioredis** + in-memory (**Redis not mandatory for SQLite dev**)      |
| `@agenix/queue`         | **BullMQ**                                                            |
| `@agenix/workers`       | **BullMQ** + `@agenix/application`                                    |
| `@agenix/events`        | in-process event bus (no reinvented infra)                            |
| `@agenix/scheduler`     | BullMQ repeatable + in-process                                        |
| `@agenix/realtime`      | **`ws`** (Node + Bun)                                                 |
| `@agenix/storage`       | **AWS SDK S3** (`@aws-sdk/client-s3`, S3-compatible) + **Nodemailer** |
| `@agenix/observability` | **Pino** + **OpenTelemetry** + health/readiness                       |

## Authentication (`@agenix/auth`, Better Auth)

```ts
const auth = createAuth({ secret: process.env.BETTER_AUTH_SECRET, baseURL, emailAndPassword: { enabled: true }, socialProviders: { github: {...} }, rateLimit: { enabled: true } });
app.get("/api/auth/*", (req) => authHandler(auth)(req)); // registration + login + OAuth + session
const session = await getSession(auth, request);
```

**Secure session defaults**: `httpOnly`, `secure` in production, `sameSite=lax`, scoped `path`, `expiresIn`, `updateAge`. **CSRF protection** (Better Auth; `csrf` toggle). **Secure cookies**. **Rate limiting**. **Session + OAuth configuration**. Secrets **server-side only**, never to frontend/agent. **Protected routes**: check `getSession` + explicit permission.

## Authorization (`@agenix/authorization`, CASL)

```ts
const ability = defineAbilitiesFor(roles, user.roles); // explicit
assertCan(ability, "update", post); // or checkPermission / hasRole
```

**Role + permission checks**; **explicit permission checks**; never trust client-supplied roles. `UnauthorizedError` (403).

## Cache (`@agenix/cache`, ioredis)

`RedisCache` (REDIS_URL; pooling; health `PING`); `MemoryCache` (SQLite dev / no Redis); `cached`. **Redis not mandatory for SQLite development.** No hidden global.

## Background jobs (`@agenix/queue`, BullMQ)

`createQueue`, `addJob`, `createWorker`, `moveToDeadLetter`, `NoopQueue` (no Redis local). **`JobPolicy`**: `retry.attempts`, `retry.backoff` (fixed/exponential), `timeoutMs`, `removeOnComplete/Fail`, **dead-letter queue**; default `attempts:3, exponential`. **Email job** via `@agenix/storage` `sendEmailJob`. **Transport separated from business.**

## Workers (`@agenix/workers`)

**Worker registration through application modules** (`register`, `registerFromModule`, reuse `@agenix/application` `ModuleDefinition`). **API-only vs separately deployed worker** (`ProcessMode`, `PROCESS_ROLE=worker`, `isWorkerProcess`). **Graceful shutdown** (`workers.close`, reverse order). Workers reuse module definitions; no duplicated logic.

## Events (`@agenix/events`)

`EventBus` `on/once/off/publish/emit`, `defineEvent`. No hidden global.

## Scheduler (`@agenix/scheduler`)

`schedule`, `scheduleCleanup`, cron `pattern`, `everyMs`, BullMQ `upsertJobScheduler`, in-process fallback, **graceful `close`**. **Scheduled cleanup task** example.

## Realtime (`@agenix/realtime`, `ws`)

`createWebSocketServer` (lifecycle `onConnection/onMessage/onClose`, `broadcast`, `close`, `noServer`), `NotificationPublisher`. **WebSocket notification**. `ws` compatible **Node + Bun**. Transport/business separated.

## Email + Storage (`@agenix/storage`)

**Nodemailer** `NodemailerProvider` + `EmailProvider` + `EmailJob`. **S3-compatible** `S3Storage` (`@aws-sdk/client-s3`; `endpoint`, `forcePathStyle`, `region`, creds server-side; MinIO/R2/S3). **File upload validation** (`validateUpload`: `maxBytes`, `allowedMimeTypes`, `allowedExtensions`, `UploadValidationError`).

## Observability (`@agenix/observability`)

**Pino** structured logging (`secretSafeLogger`, `@agenix/diagnostics`); **secret-safe logging** (`redactForLog`, `SECRET_LOG_KEYS`). **OpenTelemetry** traces (`getTracer`, `traced`, `SpanStatusCode`) + metrics (`getMeter`). **Health + readiness + liveness** (`checkHealth`, `healthEndpoint`, `readinessEndpoint`, `livenessEndpoint`; `/health`,`/ready`,`/live`; 200/503).

## Security

Secure session defaults · CSRF · secure cookies · explicit permission checks · rate limiting · file upload validation · **secret-safe logging** · no creds to agent · server-side secrets · protect auth/authz boundaries.

## Deployment

See `docs/deployment.md`. **API-only** vs **separately deployed worker** processes. **Graceful shutdown**. SQLite local dev without Redis. Node 26 + Bun.
