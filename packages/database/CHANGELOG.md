# @agenix/database

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 4: configurable SQL + NoSQL persistence. Integrates existing ORMs; no custom ORM / universal query language. Preserves M1–M3 engine + no `any`.

  @agenix/database:

  - `DatabaseAdapterRegistry`; `DatabaseAdapter<TClient>` (name, supported engines, supported runtimes, connect, shutdown, health, migration, schema inspection, transaction capabilities; `MigrationCapabilities`, `SchemaInspectionCapabilities`, `TransactionCapabilities`, `PoolingCapabilities`, `DatabaseCapabilities`).
  - `Database`: multiple named connections + default; native inferred client preserved (`DatabaseConnection<TClient>`, `client<T>()`); env-based config (`DATABASE_URL`, `DATABASE_<NAME>_*`, `DATABASE_ENGINE`, `DATABASE_ADAPTER`, `DATABASE_POOL_MAX`); local SQLite; external SQL; NoSQL; pooling where supported; **graceful shutdown**; **health checks**; **transaction context** (`AsyncLocalStorage`, `db.transaction`, `currentTransaction`, `withTransactionContext`); `@agenix/application`/`@agenix/di` (`databaseModule`, `registerDi`); `@agenix/config`.
  - **Migration CLI** `agenix db {migrate|rollback|status|seed|health|inspect|metadata|connections}` + **seed**; reuses ORM tools (drizzle-kit, MikroORM, Prisma Migrate, Mongoose).
  - **Agent-safe metadata** (schema inspection); **no credentials/connection strings to agent context** (`redactSecrets`, `SECRET_KEYS`, `DatabaseMetadata.redacted`).
  - `DatabaseError`; runtime-neutral **Node + Bun** (not assumed identical).

  @agenix/db-drizzle (**P0/P1**, `drizzle-orm@0.45`, official drivers):

  - **SQLite** `@libsql/client` + local dev (`createDrizzleSqlite`, `createDrizzleAdapter`); **PostgreSQL** `postgres` (`createDrizzlePostgres`, pooling); **MySQL** `mysql2` (`createDrizzleMySQL`, pool, `allowPublicKeyRetrieval`/`ssl`).
  - transactions; **drizzle-kit migrations**; schema inspection; seed; native `LibSQLDatabase`/`PostgresJsDatabase`/`MySql2Database`; **`migrate`**.
  - **Verified**: temp SQLite; **PostgreSQL + Testcontainers**; **MySQL + Testcontainers**; same-app SQLite↔Postgres (business logic unchanged).

  @agenix/db-mongoose (**P1**, `mongoose@9`, **NoSQL**, not SQL interface):

  - MongoDB; native `Connection`; pooling; health; schema inspection; **session transaction (replica set)**; seed; `MONGOOSE_CAPABILITIES`.
  - **Verified: MongoDB + Testcontainers** (`mongo:8`); transaction + replica set.

  @agenix/db-mikro-orm (**P2**, `@mikro-orm/core@7`):

  - MikroORM; engines; native `MikroORM`/`EntityManager`; `em.transactional`; migrator; `getMetadata`; seed; graceful.

  @agenix/db-prisma (**P2**, **Prisma 7 `@prisma/client@7` + `prisma@7`**):

  - `createPrismaConnection`, `connectPrisma`, `transactionPrisma` `$transaction`, `shutdown`, health; `prisma generate` + Migrate; seed; native `PrismaClient`; `PRISMA_CAPABILITIES`.

  Capability matrix based on actual integration tests: `docs/database-capability-matrix.md`. Per-adapter limitations + runtime compatibility documented. NoSQL not forced into SQL.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/core@1.0.0
  - @agenix/application@1.0.0
  - @agenix/config@1.0.0
  - @agenix/di@1.0.0
