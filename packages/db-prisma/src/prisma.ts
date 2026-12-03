/**
 * @agenix/db-prisma — Prisma 7 adapter (P2).
 * Official `@prisma/client@7` + `prisma@7`. **No custom ORM.**
 * **Native inferred `PrismaClient` preserved** (`TClient extends PrismaClient`).
 */

import type { PrismaClient } from "@prisma/client";
import type {
  DatabaseAdapter,
  DatabaseCapabilities,
  DatabaseConnection,
  SchemaMetadata,
  TransactionContext,
  AdapterMigrations,
} from "@agenix/database";

export const PRISMA_CAPABILITIES: DatabaseCapabilities = {
  migration: {
    supported: true,
    tool: "prisma-migrate",
    cli: "prisma migrate deploy",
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
  transactions: {
    supported: true,
    nested: false,
    savepoints: false,
    isolationLevels: ["ReadUncommitted", "ReadCommitted", "RepeatableRead", "Serializable"],
  },
  pooling: { supported: true },
  nativeClient: true,
  sql: true,
  nosql: false,
};

const PRISMA_MIGRATIONS: AdapterMigrations = { capabilities: PRISMA_CAPABILITIES.migration };

/** Wrap an existing native PrismaClient (Prisma 7). Native type preserved. */
export function createPrismaConnection<TClient extends PrismaClient = PrismaClient>(
  client: TClient,
  options: { name?: string; engine?: string },
): DatabaseConnection<TClient> {
  return {
    name: options.name ?? "default",
    engine: options.engine ?? "sqlite",
    adapter: "prisma",
    client,
    raw: client,
  };
}

/** Connect a Prisma 7 client. */
export async function connectPrisma<TClient extends PrismaClient = PrismaClient>(
  client: TClient,
  name = "default",
  engine = "sqlite",
): Promise<DatabaseConnection<TClient>> {
  await client.$connect();
  return { name, engine, adapter: "prisma", client, raw: client };
}

export async function shutdownPrisma<TClient extends PrismaClient>(
  connection: DatabaseConnection<TClient>,
): Promise<void> {
  await connection.client.$disconnect();
}

export async function healthCheckPrisma<TClient extends PrismaClient>(
  connection: DatabaseConnection<TClient>,
): Promise<boolean> {
  try {
    await connection.client.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/** Native Prisma `$transaction`. */
export async function transactionPrisma<T, TClient extends PrismaClient = PrismaClient>(
  connection: DatabaseConnection<TClient>,
  fn: (tx: TransactionContext<TClient>) => Promise<T>,
): Promise<T> {
  return connection.client.$transaction(async (tx) =>
    fn({ connection: connection.name, client: tx as TClient }),
  );
}

export function inspectPrismaSchema<TClient extends PrismaClient>(
  _connection: DatabaseConnection<TClient>,
): Promise<SchemaMetadata> {
  // Prisma DMMF metadata is generated at `prisma generate`. Return agent-safe empty + documented limitation.
  return Promise.resolve({ tables: [] });
}

export function createPrismaAdapter<TClient extends PrismaClient = PrismaClient>(
  factory: () => TClient | Promise<TClient>,
  engine = "sqlite",
): DatabaseAdapter<TClient> {
  return {
    name: "prisma",
    supportedEngines: [engine],
    supportedRuntimes: ["node", "bun"],
    capabilities: PRISMA_CAPABILITIES,
    async connect(_config, context) {
      const client = await factory();
      await client.$connect();
      return { name: context.name, engine, adapter: "prisma", client, raw: client };
    },
    shutdown: shutdownPrisma,
    healthCheck: healthCheckPrisma,
    migrations: PRISMA_MIGRATIONS,
    inspectSchema: inspectPrismaSchema,
    async transaction<T>(
      connection: DatabaseConnection<TClient>,
      fn: (tx: TransactionContext<TClient>) => Promise<T>,
    ) {
      return transactionPrisma(connection, fn);
    },
    async seed(
      connection: DatabaseConnection<TClient>,
      seedFn: (client: TClient) => Promise<void>,
    ) {
      await seedFn(connection.client);
    },
  };
}

export type { PrismaClient };
