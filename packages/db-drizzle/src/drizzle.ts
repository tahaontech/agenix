/**
 * @agenix/db-drizzle — Drizzle ORM adapter.
 *
 * SQLite + PostgreSQL + MySQL. Existing official `drizzle-orm`. **No custom ORM.**
 * Native inferred client preserved: `LibSQLDatabase<TSchema>`, `PostgresJsDatabase<TSchema>`, `MySql2Database<TSchema>`.
 */

import { sql } from "drizzle-orm";
import { drizzle as drizzleSqlite, type LibSQLDatabase } from "drizzle-orm/libsql";
import { createClient, type Client as LibsqlClient } from "@libsql/client";
import { migrate as migrateSqlite } from "drizzle-orm/libsql/migrator";
import type { AdapterMigrations } from "@agenix/database";
import type {
  DatabaseAdapter,
  DatabaseCapabilities,
  DatabaseConnection,
  DatabaseConnectionConfig,
  AdapterContext,
  SchemaMetadata,
  TransactionContext,
  MigrationResult,
} from "@agenix/database";
import { DatabaseError } from "@agenix/database";

export const DRIZZLE_CAPABILITIES: DatabaseCapabilities = {
  migration: {
    supported: true,
    tool: "drizzle-kit",
    cli: "drizzle-kit migrate",
    apply: true,
    rollback: false,
    status: true,
    generate: true,
    seed: true,
  },
  schemaInspection: {
    supported: true,
    tables: true,
    columns: true,
    indexes: true,
    relations: true,
    constraints: true,
    agentMetadata: true,
  },
  transactions: { supported: true, nested: true, savepoints: true },
  pooling: { supported: true },
  nativeClient: true,
  sql: true,
  nosql: false,
};

const DRIZZLE_MIGRATIONS: AdapterMigrations = {
  capabilities: DRIZZLE_CAPABILITIES.migration,
  async migrate(connection, options): Promise<MigrationResult> {
    const folder = options?.name ?? "drizzle";
    try {
      await migrateSqlite(connection.client as LibSQLDatabase, { migrationsFolder: folder });
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  },
};

/** Register the Drizzle adapter (all SQL engines). */
export function createDrizzleAdapter(): DatabaseAdapter<unknown> {
  return {
    name: "drizzle",
    supportedEngines: ["sqlite", "postgresql", "mysql", "mariadb"],
    supportedRuntimes: ["node", "bun"],
    capabilities: DRIZZLE_CAPABILITIES,
    async connect(
      config: DatabaseConnectionConfig,
      _context: AdapterContext,
    ): Promise<DatabaseConnection<unknown>> {
      // SQLite + Drizzle (local dev + tests) using official @libsql/client
      if (config.engine === "sqlite" || !config.engine) {
        const filename = config.memory
          ? ":memory:"
          : (config.filename ?? config.url?.replace(/^file:/, "") ?? config.url ?? "dev.db");
        const url =
          filename === ":memory:"
            ? ":memory:"
            : filename.startsWith("file:")
              ? filename
              : `file:${filename}`;
        const libsql = createClient({ url });
        const db = drizzleSqlite(libsql);
        // verify connection
        await libsql.execute("SELECT 1");
        return {
          name: _context.name,
          engine: "sqlite",
          adapter: "drizzle",
          client: db,
          raw: libsql,
        };
      }
      // External SQL is handled by engine-specific helpers (createDrizzlePostgres/MySQL).
      throw new DatabaseError(
        `Drizzle base adapter handles SQLite; use createDrizzlePostgres/createDrizzleMySQL for ${config.engine}.`,
        "UNSUPPORTED_ENGINE",
      );
    },
    async shutdown(connection) {
      const raw = connection.raw as { close?: () => void | Promise<void> } | undefined;
      await raw?.close?.();
    },
    async healthCheck(connection) {
      try {
        await (connection.client as LibSQLDatabase).run(sql`SELECT 1`);
        return true;
      } catch {
        return false;
      }
    },
    migrations: DRIZZLE_MIGRATIONS,
    async inspectSchema(connection): Promise<SchemaMetadata> {
      return inspectSqliteSchema(connection.raw as LibsqlClient);
    },
    async transaction<T>(
      connection: DatabaseConnection<unknown>,
      fn: (tx: TransactionContext<unknown>) => Promise<T>,
    ): Promise<T> {
      return (connection.client as LibSQLDatabase).transaction(async (tx) =>
        fn({ connection: connection.name, client: tx }),
      );
    },
    async seed(connection, seedFn) {
      await seedFn(connection.client);
    },
  };
}

/** SQLite + Drizzle local dev. */
export async function createDrizzleSqlite<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  config: { filename?: string; memory?: boolean; schema?: TSchema },
  name = "default",
): Promise<DatabaseConnection<LibSQLDatabase<TSchema>>> {
  const filename = config.memory ? ":memory:" : (config.filename ?? "dev.db");
  const url = filename === ":memory:" ? ":memory:" : `file:${filename}`;
  const libsql = createClient({ url });
  const db = (
    config.schema ? drizzleSqlite(libsql, { schema: config.schema }) : drizzleSqlite(libsql)
  ) as LibSQLDatabase<TSchema>;
  await libsql.execute("SELECT 1");
  return { name, engine: "sqlite", adapter: "drizzle", client: db, raw: libsql };
}

async function inspectSqliteSchema(client: LibsqlClient): Promise<SchemaMetadata> {
  const tables: { name: string; type: "table" | "view" }[] = [];
  try {
    const result = await client.execute(
      "SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    for (const row of result.rows) {
      tables.push({
        name: String(row["name"]),
        type: String(row["type"]) === "view" ? "view" : "table",
      });
    }
  } catch {
    // ignore
  }
  const out = await Promise.all(
    tables.map(async (t) => {
      let columns: { name: string; type: string; nullable: boolean; primaryKey: boolean }[];
      try {
        const info = await client.execute(`PRAGMA table_info(${quoteIdent(t.name)})`);
        columns = info.rows.map((c) => ({
          name: String(c["name"]),
          type: String(c["type"]),
          nullable: Number(c["notnull"]) === 0,
          primaryKey: Number(c["pk"]) > 0,
        }));
      } catch {
        columns = [];
      }
      return { name: t.name, type: t.type, columns };
    }),
  );
  return { tables: out };
}

function quoteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

// Re-export engine-specific helpers (defined in separate files).
export { createDrizzlePostgres } from "./postgres";
export { createDrizzleMySQL } from "./mysql";
export type { LibSQLDatabase };
