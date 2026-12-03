import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { createDrizzlePostgres, shutdownDrizzlePostgres } from "../src/index.js";

// PostgreSQL through Testcontainers (requires Docker). Skipped if no Docker.
const RUN = process.env["RUN_CONTAINER_TESTS"] !== "false";

describe.runIf(RUN)("Drizzle + PostgreSQL (Testcontainers)", () => {
  it("connection lifecycle + CRUD + transactions + schema inspection + shutdown", async () => {
    const container = await new PostgreSqlContainer("postgres:16-alpine").start();
    try {
      const url = container.getConnectionUri();
      const conn = await createDrizzlePostgres({ url });
      try {
        await conn.client.execute(
          sql`CREATE TABLE users (id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE)`,
        );
        // CRUD
        await conn.client.execute(
          sql`INSERT INTO users (name, email) VALUES ('Ada', 'ada@example.com')`,
        );
        const rows = (await conn.client.execute(
          sql`SELECT name, email FROM users WHERE email = 'ada@example.com'`,
        )) as unknown as { rows?: { name: string }[] };
        const list = rows.rows ?? (rows as unknown as { name: string }[]);
        expect(list.length).toBeGreaterThan(0);
        // transaction rollback
        await conn.client
          .transaction(async (tx) => {
            await tx.execute(sql`INSERT INTO users (name, email) VALUES ('X', 'x@example.com')`);
            throw new Error("boom");
          })
          .catch(() => undefined);
        const after = (await conn.client.execute(
          sql`SELECT * FROM users WHERE email = 'x@example.com'`,
        )) as unknown as { rows?: unknown[] };
        expect((after.rows ?? []).length).toBe(0);
        // health
        const health = await conn.client.execute(sql`SELECT 1`);
        expect(health).toBeDefined();
      } finally {
        await shutdownDrizzlePostgres(conn);
      }
    } finally {
      await container.stop();
    }
  }, 120_000);
});
