import process from "node:process";
/**
 * Database migration CLI integration + seed support.
 * **Never prints credentials/connection strings.** Reuses ORM migration tools (drizzle-kit, MikroORM, Prisma Migrate).
 */

import type { Database } from "./database";

export interface DatabaseCli {
  readonly name: "db";
  run(argv: readonly string[]): Promise<number>;
}

export type SeedRunner = (database: Database) => Promise<void> | void;

/**
 * Create `framework db ...` CLI.
 * Commands: `migrate`, `rollback`, `status`, `seed`, `health`, `inspect`, `connections`.
 */
export function createDatabaseCli(
  database: Database,
  seeds: Readonly<Record<string, SeedRunner>> = {},
): DatabaseCli {
  return {
    name: "db",
    async run(argv: readonly string[]): Promise<number> {
      const [command, connection, ...rest] = argv;
      const conn = connection && connection !== "--" ? connection : undefined;
      try {
        switch (command) {
          case "migrate": {
            const adapter = database.adapterFor(conn);
            const res = await adapter.migrations.migrate?.(
              database.get(conn),
              rest[0] ? { name: rest[0] } : undefined,
            );
            return res?.ok === false ? 1 : 0;
          }
          case "rollback": {
            const adapter = database.adapterFor(conn);
            const res = await adapter.migrations.rollback?.(database.get(conn));
            return res?.ok === false ? 1 : 0;
          }
          case "status": {
            const adapter = database.adapterFor(conn);
            await adapter.migrations.status?.(database.get(conn));
            return 0;
          }
          case "seed": {
            const name = conn ?? database.defaultName;
            const seedFn = seeds[name] ?? seeds["default"];
            if (!seedFn) return 1;
            const adapter = database.adapterFor(name);
            const connection = database.get(name);
            if (adapter.seed)
              await adapter.seed(connection, async (client) => {
                void client;
                await seedFn(database);
              });
            else await seedFn(database);
            return 0;
          }
          case "health": {
            const health = await database.healthCheck();
            // no credentials
            process.stdout.write(JSON.stringify(health) + "\\n");
            return Object.values(health).every(Boolean) ? 0 : 1;
          }
          case "inspect":
          case "metadata": {
            const metadata = await database.metadata();
            process.stdout.write(JSON.stringify(metadata, null, 2) + "\\n");
            return 0;
          }
          case "connections": {
            process.stdout.write(JSON.stringify(database.names()) + "\\n");
            return 0;
          }
          default:
            return 1;
        }
      } catch {
        return 1;
      }
    },
  };
}
