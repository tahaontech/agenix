/** PostgreSQL + Drizzle (official `postgres` driver). Native `PostgresJsDatabase<TSchema>` preserved. */

import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import type { DatabaseConnection, SchemaMetadata } from "@agenix/database";

/** Connect PostgreSQL + Drizzle. */
export async function createDrizzlePostgres<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  config: {
    url?: string;
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    schema?: TSchema;
    max?: number;
  },
  name = "default",
): Promise<DatabaseConnection<PostgresJsDatabase<TSchema>>> {
  const url = config.url ?? buildPgUrl(config);
  const client = postgres(url, { max: config.max ?? 10 });
  const db = (
    config.schema ? drizzlePg(client, { schema: config.schema }) : drizzlePg(client)
  ) as PostgresJsDatabase<TSchema>;
  await db.execute(sql`SELECT 1`);
  return {
    name,
    engine: "postgresql",
    adapter: "drizzle",
    client: db,
    raw: client,
  };
}

export async function shutdownDrizzlePostgres(connection: {
  readonly raw: unknown;
}): Promise<void> {
  const client = connection.raw as { end?: () => Promise<void> } | undefined;
  await client?.end?.();
}

export async function healthCheckDrizzlePostgres(
  connection: DatabaseConnection<PostgresJsDatabase>,
): Promise<boolean> {
  try {
    await connection.client.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

export async function transactionDrizzlePostgres<T, TSchema extends Record<string, unknown>>(
  connection: DatabaseConnection<PostgresJsDatabase<TSchema>>,
  fn: (tx: PostgresJsDatabase<TSchema>) => Promise<T>,
): Promise<T> {
  return connection.client.transaction(async (tx) => fn(tx));
}

export async function migrateDrizzlePostgres(
  connection: DatabaseConnection<PostgresJsDatabase>,
  migrationsFolder = "drizzle",
): Promise<{ ok: boolean; message?: string }> {
  try {
    await migratePg(connection.client, { migrationsFolder });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function inspectPostgresSchema(
  connection: DatabaseConnection<PostgresJsDatabase>,
): Promise<SchemaMetadata> {
  try {
    const result = await connection.client.execute(sql`
      SELECT table_name, column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position
    `);
    const rows = (result as unknown as { rows?: Record<string, unknown>[] }).rows ?? result;
    const map = new Map<string, { name: string; type: string; nullable: boolean }[]>();
    for (const row of rows) {
      const table = String(row["table_name"]);
      const arr = map.get(table) ?? [];
      arr.push({
        name: String(row["column_name"]),
        type: String(row["data_type"]),
        nullable: String(row["is_nullable"]) === "YES",
      });
      map.set(table, arr);
    }
    return {
      tables: [...map.entries()].map(([name, columns]) => ({
        name,
        type: "table" as const,
        columns,
      })),
    };
  } catch {
    return { tables: [] };
  }
}

function buildPgUrl(c: {
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
}): string {
  const host = c.host ?? "localhost";
  const port = c.port ?? 5432;
  const user = c.username
    ? `${encodeURIComponent(c.username)}${c.password ? `:${encodeURIComponent(c.password)}` : ""}@`
    : "";
  return `postgresql://${user}${host}:${port}/${c.database ?? "postgres"}`;
}

export type { PostgresJsDatabase };
