/**
 * @agenix/db-mikro-orm — MikroORM adapter (P2).
 * Official `@mikro-orm/core`. Native `MikroORM` + `EntityManager` preserved.
 * NOT a custom ORM. Engine drivers (@mikro-orm/sqlite/postgresql/mysql/mongodb) are peer-style optional.
 */

import { MikroORM, type EntityManager, type Options } from "@mikro-orm/core";
import type {
  DatabaseAdapter,
  DatabaseCapabilities,
  DatabaseConnection,
  SchemaMetadata,
  TransactionContext,
  AdapterMigrations,
  MigrationResult,
} from "@agenix/database";

export const MIKROORM_CAPABILITIES: DatabaseCapabilities = {
  migration: {
    supported: true,
    tool: "mikro-orm",
    cli: "mikro-orm migration:up",
    apply: true,
    rollback: true,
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
  transactions: { supported: true, nested: true, savepoints: true, sessions: true },
  pooling: { supported: true },
  nativeClient: true,
  sql: true,
  nosql: false,
};

const MIKROORM_MIGRATIONS: AdapterMigrations = {
  capabilities: MIKROORM_CAPABILITIES.migration,
  async migrate(connection): Promise<MigrationResult> {
    try {
      const orm = (connection as DatabaseConnection<MikroORM>).client;
      await orm.migrator.up();
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  },
  async rollback(connection): Promise<MigrationResult> {
    try {
      await (connection as DatabaseConnection<MikroORM>).client.migrator.down();
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  },
};

/** Connect MikroORM. `options` = official `@mikro-orm` `Options`. */
export async function createMikroOrmConnection(
  options: Options,
  name = "default",
): Promise<DatabaseConnection<MikroORM>> {
  const orm = await MikroORM.init(options);
  return { name, engine: "sqlite", adapter: "mikro-orm", client: orm, raw: orm };
}

export async function shutdownMikroOrm(connection: DatabaseConnection<MikroORM>): Promise<void> {
  await connection.client.close();
}

export async function healthCheckMikroOrm(
  connection: DatabaseConnection<MikroORM>,
): Promise<boolean> {
  try {
    await connection.client.checkConnection();
    return true;
  } catch {
    return false;
  }
}

export async function transactionMikroOrm<T>(
  connection: DatabaseConnection<MikroORM>,
  fn: (tx: TransactionContext<EntityManager>) => Promise<T>,
): Promise<T> {
  return connection.client.em
    .fork()
    .transactional(async (em) => fn({ connection: connection.name, client: em }));
}

export function inspectMikroOrmSchema(
  connection: DatabaseConnection<MikroORM>,
): Promise<SchemaMetadata> {
  try {
    const metadata = connection.client.getMetadata();
    const tables = [...metadata.getAll().values()].map((m) => ({
      name: m.tableName,
      type: "table" as const,
      columns: m.props.map((p) => ({
        name: p.fieldNames[0] ?? p.name,
        nullable: p.nullable === true,
        primaryKey: p.primary === true,
        type: String(p.type),
      })),
    }));
    return Promise.resolve({ tables });
  } catch {
    return Promise.resolve({ tables: [] });
  }
}

export function createMikroOrmAdapter(
  engine: "sqlite" | "postgresql" | "mysql" | "mongodb" = "sqlite",
): DatabaseAdapter<MikroORM> {
  return {
    name: "mikro-orm",
    supportedEngines: [engine],
    supportedRuntimes: ["node", "bun"],
    capabilities: MIKROORM_CAPABILITIES,
    async connect(config, context) {
      return createMikroOrmConnection(
        {
          ...(config.options as Options | undefined),
          type: engine,
          ...(config.url ? { clientUrl: config.url } : {}),
          ...(config.filename ? { dbName: config.filename } : {}),
          ...(config.database ? { dbName: config.database } : {}),
        } as Options,
        context.name,
      );
    },
    shutdown: shutdownMikroOrm,
    healthCheck: healthCheckMikroOrm,
    migrations: MIKROORM_MIGRATIONS,
    inspectSchema: inspectMikroOrmSchema,
    async transaction<T>(
      connection: DatabaseConnection<MikroORM>,
      fn: (tx: TransactionContext<MikroORM>) => Promise<T>,
    ) {
      return connection.client.em
        .fork()
        .transactional(async (em) =>
          fn({ connection: connection.name, client: em as unknown as MikroORM }),
        );
    },
    async seed(connection, seedFn) {
      await seedFn(connection.client);
    },
  };
}

export type { MikroORM, EntityManager };
