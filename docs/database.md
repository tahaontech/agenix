# Database persistence

`@agenix/database` + ORM adapters. **Integrates existing ORMs; no custom ORM / universal query language.**

```ts
import { Database, globalDatabaseAdapters, localSqliteConfig } from "@agenix/database";
import { createDrizzleAdapter } from "@agenix/db-drizzle";
import { createMongooseAdapter } from "@agenix/db-mongoose";

globalDatabaseAdapters.register(createDrizzleAdapter());
globalDatabaseAdapters.register(createMongooseAdapter());

const db = await Database.create(localSqliteConfig("dev.db", "drizzle")); // local SQLite dev
// or env: Database.create(envDatabaseConfig(process.env, ["main","analytics"]))
// or explicit named connections + `default`.

const users = db.client("main"); // native inferred ORM client; no creds in agent context
await db.transaction(async (tx) => {
  /* native ORM transaction; currentTransaction() */
});
await db.healthCheck();
await db.metadata(); // agent-safe schema; NO credentials
await db.close(); // graceful shutdown
```

## Adapters

| Package                | ORM          | Engines                         | Priority |
| ---------------------- | ------------ | ------------------------------- | -------- |
| `@agenix/db-drizzle`   | Drizzle      | SQLite / PostgreSQL / MySQL     | P0/P1    |
| `@agenix/db-mongoose`  | Mongoose     | MongoDB (NoSQL)                 | P1       |
| `@agenix/db-mikro-orm` | MikroORM     | SQLite/PG/MySQL/MariaDB/MongoDB | P2       |
| `@agenix/db-prisma`    | **Prisma 7** | SQLite/PG/MySQL/...             | P2       |

## Configuration (env; secrets server-side only)

`DATABASE_URL`, `DATABASE_<NAME>_URL`, `DATABASE_ENGINE`, `DATABASE_ADAPTER`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_FILENAME`, `DATABASE_POOL_MAX`, `DATABASE_<NAME>_*`. Local SQLite `localSqliteConfig`. External SQL / NoSQL. Pooling where supported. **Never exposes credentials/connection strings to agent context.**

## CLI (`agenix db ...`)

`migrate` · `rollback` · `status` · `seed` · `health` · `inspect`/`metadata` · `connections`. Reuses ORM migration tools. **No credentials printed.**

## Transactions + context

Native per-ORM. `db.transaction(fn, name?)`. `AsyncLocalStorage`. MongoDB transactions **require replica set**.

## Migrations + seeds

drizzle-kit (`drizzle-kit migrate/generate`), MikroORM migrator, **Prisma Migrate** (`prisma migrate` + `prisma generate`), Mongoose; seed through ORM.

## Capability matrix + limitations

`docs/database-capability-matrix.md`. **NoSQL not forced into SQL.** Node 26 + Bun 1.4 explicit; verify per adapter/runtime. No `any`. No creds to agent.
