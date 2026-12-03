# Docker deployment templates (`@agenix/deployment`)

Five templates. `dockerTemplate(kind)`. Node 26 Alpine; `corepack enable`; `pnpm install --frozen-lockfile`; `pnpm build`; `NODE_ENV=production`; `HEALTHCHECK /health`.

## 1. Single-process monolith (`single-process-monolith`)

One container API+app. `CMD node dist/server.js`.

## 2. API + separate worker processes (`api-plus-worker`)

`Dockerfile` API + `Dockerfile.worker` (`node dist/worker.js`); `docker-compose` api+worker(+redis). **Separately deployed worker** `@agenix/workers`.

## 3. SQLite local deployment (`sqlite-local`)

SQLite; volume `/app/data`; **no Redis mandatory**; local.

## 4. PostgreSQL production (`postgresql-production`)

`DATABASE_URL=postgresql://...`; `postgres:16-alpine`; production.

## 5. Redis-backed jobs (`redis-jobs`)

`redis:7-alpine`; `@agenix/queue` BullMQ; worker.

Production startup; health checks; `@agenix/observability`. No secrets baked into image; env server-side.
