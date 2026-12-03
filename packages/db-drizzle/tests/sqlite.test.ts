import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { sql } from "drizzle-orm";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDrizzleSqlite } from "../src/index.js";
import type { DatabaseConnection } from "@agenix/database";
import type { LibSQLDatabase } from "drizzle-orm/libsql";

let dir: string;
let conn: DatabaseConnection<LibSQLDatabase>;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "fw-drizzle-sqlite-"));
  conn = await createDrizzleSqlite({ filename: join(dir, "test.db") });
  await conn.client.run(
    sql`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE)`,
  );
});

afterEach(async () => {
  await (conn.raw as { close?: () => void }).close?.();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    /* windows file lock */
  }
});

describe("Drizzle + SQLite integration", () => {
  it("connection lifecycle + temp DB", async () => {
    const res = await conn.client.run(sql`SELECT 1 as one`);
    expect(res).toBeDefined();
  });

  it("CRUD", async () => {
    await conn.client.run(sql`INSERT INTO users (name, email) VALUES ('Ada', 'ada@example.com')`);
    const inserted = await conn.client.all<{ id: number; name: string; email: string }>(
      sql`SELECT * FROM users WHERE email = 'ada@example.com'`,
    );
    expect(inserted[0]?.name).toBe("Ada");
    await conn.client.run(sql`UPDATE users SET name = 'Ada L' WHERE id = ${inserted[0]!.id}`);
    const updated = await conn.client.all<{ name: string }>(
      sql`SELECT name FROM users WHERE id = ${inserted[0]!.id}`,
    );
    expect(updated[0]?.name).toBe("Ada L");
    await conn.client.run(sql`DELETE FROM users WHERE id = ${inserted[0]!.id}`);
    const after = await conn.client.all(sql`SELECT * FROM users`);
    expect(after.length).toBe(0);
  });

  it("transactions rollback on error", async () => {
    await expect(
      conn.client.transaction(async (tx) => {
        await tx.run(sql`INSERT INTO users (name, email) VALUES ('X', 'x@example.com')`);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const rows = await conn.client.all(sql`SELECT * FROM users WHERE email = 'x@example.com'`);
    expect(rows.length).toBe(0);
  });

  it("multiple simultaneous connections", async () => {
    const conn2 = await createDrizzleSqlite({ filename: join(dir, "test2.db") });
    await conn2.client.run(sql`CREATE TABLE t (id INTEGER PRIMARY KEY)`);
    await conn2.client.run(sql`INSERT INTO t (id) VALUES (1)`);
    const a = await conn.client.all(sql`SELECT * FROM users`);
    const b = await conn2.client.all(sql`SELECT * FROM t`);
    expect(a.length).toBe(0);
    expect(b.length).toBe(1);
    await (conn2.raw as { close?: () => void }).close?.();
  });

  it("connection failure handling", async () => {
    await expect(
      createDrizzleSqlite({ filename: join(dir, "nope", "nope", "x.db") }),
    ).rejects.toThrow();
  });

  it("graceful shutdown", async () => {
    const c = await createDrizzleSqlite({ filename: join(dir, "shut.db") });
    await (c.raw as { close?: () => void }).close?.();
    expect(true).toBe(true);
  });
});
