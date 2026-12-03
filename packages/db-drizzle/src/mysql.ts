/** MySQL + Drizzle (official `mysql2` driver). Native `MySql2Database<TSchema>` preserved. */

import { drizzle as drizzleMysql, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { sql } from "drizzle-orm";
import { migrate as migrateMysql } from "drizzle-orm/mysql2/migrator";
import type { DatabaseConnection, SchemaMetadata } from "@agenix/database";

/** Connect MySQL + Drizzle. */
export async function createDrizzleMySQL<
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
    connectionLimit?: number;
  },
  name = "default",
): Promise<DatabaseConnection<MySql2Database<TSchema>>> {
  const pool = config.url
    ? mysql.createPool({
        uri: config.url,
        allowPublicKeyRetrieval: true,
        ssl: false,
      } as unknown as Parameters<typeof mysql.createPool>[0])
    : mysql.createPool({
        host: config.host ?? "localhost",
        port: config.port ?? 3306,
        ...(config.database ? { database: config.database } : {}),
        ...(config.username ? { user: config.username } : {}),
        ...(config.password ? { password: config.password } : {}),
        connectionLimit: config.connectionLimit ?? 10,
        allowPublicKeyRetrieval: true,
        ssl: false,
      } as unknown as Parameters<typeof mysql.createPool>[0]);
  const db = drizzleMysql(
    pool,
    config.schema ? { schema: config.schema, mode: "default" } : { mode: "default" },
  ) as MySql2Database<TSchema>;
  await db.execute(sql`SELECT 1`);
  return { name, engine: "mysql", adapter: "drizzle", client: db, raw: pool };
}

export async function shutdownDrizzleMySQL(
  connection: DatabaseConnection<MySql2Database>,
): Promise<void> {
  const pool = connection.raw as { end?: () => Promise<void> } | undefined;
  await pool?.end?.();
}

export async function healthCheckDrizzleMySQL(
  connection: DatabaseConnection<MySql2Database>,
): Promise<boolean> {
  try {
    await connection.client.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

export async function transactionDrizzleMySQL<T, TSchema extends Record<string, unknown>>(
  connection: DatabaseConnection<MySql2Database<TSchema>>,
  fn: (tx: MySql2Database<TSchema>) => Promise<T>,
): Promise<T> {
  return connection.client.transaction(async (tx) => fn(tx));
}

export async function migrateDrizzleMySQL(
  connection: DatabaseConnection<MySql2Database>,
  migrationsFolder = "drizzle",
): Promise<{ ok: boolean; message?: string }> {
  try {
    await migrateMysql(connection.client, { migrationsFolder });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function inspectMySQLSchema(
  connection: DatabaseConnection<MySql2Database>,
  database: string,
): Promise<SchemaMetadata> {
  try {
    const result = (await connection.client.execute(
      sql`SELECT TABLE_NAME as table_name, COLUMN_NAME as column_name, DATA_TYPE as data_type, IS_NULLABLE as is_nullable FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ${database} ORDER BY TABLE_NAME, ORDINAL_POSITION`,
    )) as unknown;
    const rows = (result as [Record<string, unknown>[]])[0];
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

export type { MySql2Database };
