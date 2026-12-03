import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import {
  createDrizzleSqlite,
  createDrizzlePostgres,
  shutdownDrizzlePostgres,
} from "../src/index.js";
import type {} from "drizzle-orm/libsql";
import type {} from "drizzle-orm/postgres-js";

// Minimal business logic shared across adapters — ONLY the configured ORM adapter changes.
interface AnyDb {
  execute: (q: unknown) => Promise<unknown>;
  run?: (q: unknown) => Promise<unknown>;
  all?: (q: unknown) => Promise<unknown[]>;
}

async function createUser(db: AnyDb, name: string, email: string): Promise<void> {
  const query = sql`INSERT INTO users (name, email) VALUES (${name}, ${email})`;
  if (db.run) await db.run(query);
  else await db.execute(query);
}
async function listUsers(db: AnyDb): Promise<{ name: string; email: string }[]> {
  const query = sql`SELECT name, email FROM users ORDER BY name`;
  if (db.all) return (await db.all(query)) as { name: string; email: string }[];
  const res = await db.execute(query);
  return (
    (res as { rows?: { name: string; email: string }[] }).rows ??
    (res as { name: string; email: string }[])
  );
}

const CREATE_SQLITE = `CREATE TABLE users (id integer primary key, name text not null, email text not null unique)`;
const CREATE_PG = `CREATE TABLE users (id serial primary key, name text not null, email text not null unique)`;

describe("same application: SQLite local vs PostgreSQL external (only adapter config changes)", () => {
  it("SQLite locally", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fw-sameapp-"));
    const conn = await createDrizzleSqlite({ filename: join(dir, "app.db") });
    try {
      await conn.client.run(sql.raw(CREATE_SQLITE));
      await createUser(conn.client as unknown as AnyDb, "Ada", "ada@example.com");
      const users = await listUsers(conn.client as unknown as AnyDb);
      expect(users).toEqual([{ name: "Ada", email: "ada@example.com" }]);
    } finally {
      await (conn.raw as { close?: () => void }).close?.();
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } catch {
        /* win lock */
      }
    }
  });

  it.runIf(process.env["RUN_CONTAINER_TESTS"] !== "false")(
    "PostgreSQL externally (Testcontainers)",
    async () => {
      const container = await new PostgreSqlContainer("postgres:16-alpine").start();
      let conn: Awaited<ReturnType<typeof createDrizzlePostgres>> | undefined;
      try {
        conn = await createDrizzlePostgres({ url: container.getConnectionUri() });
        await conn.client.execute(sql.raw(CREATE_PG));
        await createUser(conn.client as unknown as AnyDb, "Ada", "ada@example.com");
        const users = await listUsers(conn.client as unknown as AnyDb);
        expect(users).toEqual([{ name: "Ada", email: "ada@example.com" }]);
      } finally {
        if (conn) await shutdownDrizzlePostgres(conn);
        await container.stop();
      }
    },
    120_000,
  );
});
