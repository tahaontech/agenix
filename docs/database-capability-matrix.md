# Database capability matrix

Based on **actual integration tests** (see packages' `tests/`, run with `TESTCONTAINERS_RYUK_DISABLED=true`, Docker available).

Legend: ✅ verified by integration test · 🟡 implemented + typechecked, not asserted in this env · ❌ not supported.

## Core requirements per adapter

| Capability                                                               | `@agenix/db-drizzle` SQLite | `@agenix/db-drizzle` PostgreSQL | `@agenix/db-drizzle` MySQL | `@agenix/db-mongoose` MongoDB  | `@agenix/db-mikro-orm`          | `@agenix/db-prisma` (Prisma 7) |
| ------------------------------------------------------------------------ | --------------------------- | ------------------------------- | -------------------------- | ------------------------------ | ------------------------------- | ------------------------------ |
| Adapter name                                                             | drizzle                     | drizzle                         | drizzle                    | mongoose                       | mikro-orm                       | prisma                         |
| Engines                                                                  | sqlite                      | postgresql                      | mysql                      | mongodb                        | sqlite/pg/mysql/mariadb/mongodb | sqlite/pg/mysql/...            |
| Priority                                                                 | P0                          | P0                              | P1                         | P1                             | P2                              | P2                             |
| SQL / NoSQL                                                              | SQL                         | SQL                             | SQL                        | **NoSQL**                      | SQL(+Mongo)                     | SQL(+Mongo)                    |
| Native inferred client                                                   | `LibSQLDatabase<TSchema>`   | `PostgresJsDatabase<TSchema>`   | `MySql2Database<TSchema>`  | `Connection`                   | `MikroORM`/`EntityManager`      | `PrismaClient`                 |
| Connection init                                                          | ✅                          | ✅                              | ✅                         | ✅                             | 🟡                              | 🟡                             |
| Shutdown / graceful                                                      | ✅                          | ✅                              | ✅                         | ✅                             | 🟡                              | 🟡                             |
| Health check                                                             | ✅                          | ✅                              | ✅                         | ✅                             | 🟡 `checkConnection`            | 🟡 `$queryRaw`                 |
| Pooling                                                                  | ✅ (`@libsql`)              | ✅ (`postgres` `max`)           | ✅ (`mysql2` pool)         | ✅ (`maxPoolSize`)             | 🟡                              | 🟡                             |
| CRUD                                                                     | ✅                          | ✅                              | ✅                         | ✅                             | 🟡                              | 🟡                             |
| Transactions                                                             | ✅ rollback                 | ✅ rollback                     | ✅                         | ✅ session + **replica set**   | 🟡 `em.transactional`           | 🟡 `$transaction`              |
| Savepoints / nested                                                      | ✅                          | ✅                              | (n/a mysql)                | ❌                             | 🟡                              | ❌                             |
| Migrations                                                               | drizzle-kit                 | drizzle-kit                     | drizzle-kit                | Mongoose + custom              | MikroORM migrator               | Prisma Migrate                 |
| Migration CLI                                                            | `agenix db migrate`         | ✓                               | ✓                          | ✓                              | ✓ `mikro-orm migration:*`       | ✓ `prisma migrate`             |
| Seed                                                                     | ✅ ORM                      | ✅ ORM                          | ✅ ORM                     | ✅ Mongoose                    | ✅ ORM                          | ✅ Prisma seed                 |
| Schema inspection                                                        | ✅ `sqlite_master`+PRAGMA   | ✅ `information_schema`         | ✅ `information_schema`    | ✅ `listCollections`+`indexes` | 🟡 `getMetadata()`              | 🟡 DMMF (generated)            |
| Agent-safe metadata                                                      | ✅ redacted                 | ✅ redacted                     | ✅ redacted                | ✅ redacted                    | ✅ redacted                     | ✅ redacted                    |
| **No credentials to agent**                                              | ✅                          | ✅                              | ✅                         | ✅                             | ✅                              | ✅                             |
| Runtime: **Node**                                                        | ✅                          | ✅                              | ✅                         | ✅                             | 🟡 Node                         | 🟡 Node                        |
| Runtime: **Bun**                                                         | 🟡 supported                | 🟡 supported                    | 🟡 supported               | 🟡 supported                   | 🟡                              | 🟡                             |
| Same app SQLite↔Postgres (business logic unchanged; only adapter config) | ✅                          | ✅                              | —                          | —                              | —                               | —                              |

## What was actually run (this repo, Docker + temp SQLite)

**`@agenix/db-drizzle` — 10 tests / 4 files, PASS:**

- SQLite temp DB: lifecycle, CRUD, transaction rollback, multiple connections, connection failure, graceful shutdown.
- **PostgreSQL via `@testcontainers/postgresql` (`postgres:16-alpine`)**: lifecycle, CRUD, transaction rollback, health, shutdown.
- **MySQL via `@testcontainers/mysql` (`mysql:8.4`)**: lifecycle, CRUD, transaction, shutdown (`allowPublicKeyRetrieval`, `ssl:false`).
- **Same-app**: SQLite local == PostgreSQL external, identical business logic; only configured adapter changes.

**`@agenix/db-mongoose` — 2 tests, PASS:**

- **MongoDB via `@testcontainers/mongodb` (`mongo:8`)**: lifecycle, CRUD, schema inspection, shutdown, health; `directConnection`.
- **MongoDB transaction via replica set**: `session.withTransaction`. **MongoDB transactions require a replica set.**

**`pnpm check` 43/43 · `pnpm boundaries` ✓ · `pnpm package:validate` ✓.**

## `@agenix/database` core guarantees

- **No custom ORM / universal query language.** Existing official ORMs (`drizzle-orm`+`drizzle-kit`, `mongoose`, `@mikro-orm`, `@prisma/client`+`prisma@7`).
- **Multiple named connections + default**; env-based config (`DATABASE_URL`, `DATABASE_<NAME>_*`, `DATABASE_ENGINE`,`DATABASE_ADAPTER`,`DATABASE_POOL_MAX`,...); **local SQLite dev**; external SQL; NoSQL. **Connection pooling where supported.**
- **Graceful shutdown** (reverse order; aggregate errors). **Health checks.** **Transaction context** (`AsyncLocalStorage`, `currentTransaction`, `withTransactionContext`, `db.transaction`). **Migration CLI** `agenix db {migrate|rollback|status|seed|health|inspect|metadata|connections}`. **Seed** through ORM. **Schema inspection** agent-safe.
- **`DatabaseAdapterRegistry`**: name, supported engines, supported runtimes, connect, shutdown, health, migration, schema inspection, transaction capabilities.
- **`@agenix/application` + `@agenix/di` integration** (`databaseModule`, `db.registerDi`). **`@agenix/config`.** NoSQL not forced into SQL.
- **No credentials/connection strings to agent context** (`redactSecrets`, `SECRET_KEYS`, `describeConnection`, `DatabaseMetadata.redacted`, CLI output safe).

## Limitations per adapter

- **drizzle-sqlite**: no native `rollback` migration tool via drizzle-kit (apply/generate/status); MySQL no savepoints in all cases; pooling driver-specific.
- **drizzle-postgres**: needs reachable PostgreSQL; `allowPublicKeyRetrieval`/`ssl` per server; introspection `public` schema by default.
- **drizzle-mysql**: `mysql2` auth (`caching_sha2_password`: `allowPublicKeyRetrieval` or TLS); `mode:default`; transactions; MySQL 8.4.
- **mongoose**: **NoSQL, NOT SQL interface**; **transactions require replica set**; no SQL `information_schema`; constraints differ; schema inspection from collections/indexes; `readyState`. Mongoose on Bun verify per version.
- **mikro-orm**: engine drivers (`@mikro-orm/sqlite/postgresql/mysql/mariadb/mongodb`) installed separately; per-runtime check; `orm.schema` + migrator; entity metadata; not a new ORM.
- **prisma (7)**: `prisma generate` required; schema migrations (`prisma migrate`); `@prisma/client` generated; `$transaction` nested limited; **`@prisma/client` on Bun verify per version**; `inspectSchema` uses generated DMMF (documented).
- **Runtime**: Node 26 + Bun 1.4 explicitly; **not assumed identical**; native deps/drivers per runtime; test on target runtime. No runtime is faked.
