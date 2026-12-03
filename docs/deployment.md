# Deployment

## Process modes

- **API-only**: `ProcessMode="api-only"`; no workers in the API process. `@agenix/backend-hono` HTTP. Health `/health`, readiness `/ready`, liveness `/live`.
- **Separately deployed worker**: `PROCESS_ROLE=worker` (or `ProcessMode="worker"`); `WorkerRegistry.start(app,...)`. **Same `@agenix/application` modules** reused. **Graceful shutdown** `SIGTERM`/`SIGINT` → `workers.close()`, `queue.close()`, `cache.close()`, `db.close()`, `scheduler.close()`, `realtime.close()`, OTel `shutdown`.
- **Combined**: `"combined"`.

## Environment (server-side secrets; never exposed to frontend/agent)

`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL`, `REDIS_URL`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_ENDPOINT`, `SMTP_*`, `OTEL_*`, `LOG_LEVEL`. **SQLite local dev without Redis.** No creds in logs/agent.

## Example

`examples/production`. Run API + worker separately. Node 26 + Bun compatible targets; verify per adapter. **Pino + OpenTelemetry**. Health/readiness for orchestrators. Retry/timeout/dead-letter. CSRF + secure cookies + rate limiting + upload validation.
