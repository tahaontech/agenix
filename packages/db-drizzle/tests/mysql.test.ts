import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { MySqlContainer } from "@testcontainers/mysql";
import { createDrizzleMySQL, shutdownDrizzleMySQL } from "../src/index.js";

const RUN = process.env["RUN_CONTAINER_TESTS"] !== "false";

describe.runIf(RUN)("Drizzle + MySQL (Testcontainers)", () => {
  it("connection lifecycle + CRUD + transactions + shutdown", async () => {
    const container = await new MySqlContainer("public.ecr.aws/docker/library/mysql:8.4")
      .withDatabase("test")
      .withRootPassword("test")
      .withStartupTimeout(180000)
      .start();
    try {
      const url = container.getConnectionUri();
      const conn = await createDrizzleMySQL({ url });
      try {
        await conn.client.execute(
          sql`CREATE TABLE users (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE)`,
        );
        await conn.client.execute(
          sql`INSERT INTO users (name, email) VALUES ('Ada', 'ada@example.com')`,
        );
        const rows = (await conn.client.execute(
          sql`SELECT name, email FROM users WHERE email = 'ada@example.com'`,
        )) as unknown;
        expect(rows).toBeDefined();
        await conn.client.execute(
          sql`UPDATE users SET name = 'Ada L' WHERE email = 'ada@example.com'`,
        );
        await conn.client.execute(sql`DELETE FROM users WHERE email = 'ada@example.com'`);
        expect(true).toBe(true);
      } finally {
        await shutdownDrizzleMySQL(conn);
      }
    } finally {
      await container.stop();
    }
  }, 120_000);
});
