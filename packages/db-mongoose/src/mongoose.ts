/**
 * @agenix/db-mongoose — MongoDB + Mongoose adapter.
 *
 * Existing official `mongoose`. **NoSQL; NOT forced into SQL/universal query interface.**
 * Native inferred Mongoose `Connection`/`Mongoose` preserved. MongoDB transactions need a replica set.
 */

import mongoose, { type Connection, type ClientSession } from "mongoose";
import type {
  DatabaseAdapter,
  DatabaseCapabilities,
  DatabaseConnection,
  SchemaMetadata,
  TransactionContext,
  AdapterMigrations,
} from "@agenix/database";

export const MONGOOSE_CAPABILITIES: DatabaseCapabilities = {
  migration: {
    supported: true,
    tool: "mongoose",
    cli: "migrate",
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
    constraints: false,
    agentMetadata: true,
  },
  transactions: {
    supported: true,
    nested: false,
    savepoints: false,
    sessions: true,
    requiresReplicaSet: true,
  },
  pooling: { supported: true },
  nativeClient: true,
  sql: false,
  nosql: true,
};

const MONGOOSE_MIGRATIONS: AdapterMigrations = { capabilities: MONGOOSE_CAPABILITIES.migration };

/** Connect MongoDB + Mongoose. */
export async function createMongooseConnection(
  config: {
    url?: string;
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    maxPoolSize?: number;
  },
  name = "default",
): Promise<DatabaseConnection<Connection>> {
  const url = config.url ?? buildMongoUrl(config);
  const connection = mongoose.createConnection(url, {
    ...(config.maxPoolSize ? { maxPoolSize: config.maxPoolSize } : {}),
    ...(config.database ? { dbName: config.database } : {}),
  });
  await connection.asPromise();
  return {
    name,
    engine: "mongodb",
    adapter: "mongoose",
    client: connection,
    raw: connection.getClient(),
  };
}

export async function shutdownMongoose(connection: DatabaseConnection<Connection>): Promise<void> {
  await connection.client.close();
}

export async function healthCheckMongoose(
  connection: DatabaseConnection<Connection>,
): Promise<boolean> {
  try {
    const client = connection.raw as {
      db?: () => { admin?: () => { ping?: () => Promise<unknown> } };
    };
    await client.db?.().admin?.().ping?.();
    return Number(connection.client.readyState) === 1;
  } catch {
    return false;
  }
}

/** MongoDB native transaction (session). **Requires replica set.** */
export async function transactionMongoose<T>(
  connection: DatabaseConnection<Connection>,
  fn: (tx: TransactionContext<Connection>, session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await connection.client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn({ connection: connection.name, client: connection.client }, session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function inspectMongooseSchema(
  connection: DatabaseConnection<Connection>,
): Promise<SchemaMetadata> {
  try {
    const db = connection.client.db;
    if (!db) return { tables: [] };
    const collections = await db.listCollections().toArray();
    const tables = await Promise.all(
      collections.map(async (c) => {
        let indexes: { name: string; unique: boolean; columns: string[] }[];
        try {
          const idx = await db.collection(c.name).indexes();
          indexes = idx.map((i) => ({
            name: String(i.name),
            unique: Boolean(i.unique),
            columns: Object.keys(i.key),
          }));
        } catch {
          indexes = [];
        }
        return { name: c.name, type: "collection" as const, indexes };
      }),
    );
    return { tables };
  } catch {
    return { tables: [] };
  }
}

/** Mongoose adapter for the registry. */
export function createMongooseAdapter(): DatabaseAdapter<Connection> {
  return {
    name: "mongoose",
    supportedEngines: ["mongodb"],
    supportedRuntimes: ["node", "bun"],
    capabilities: MONGOOSE_CAPABILITIES,
    async connect(config, context) {
      return createMongooseConnection(config, context.name);
    },
    shutdown: shutdownMongoose,
    healthCheck: healthCheckMongoose,
    migrations: MONGOOSE_MIGRATIONS,
    inspectSchema: inspectMongooseSchema,
    async transaction<T>(
      connection: DatabaseConnection<Connection>,
      fn: (tx: TransactionContext<Connection>) => Promise<T>,
    ): Promise<T> {
      return transactionMongoose(connection, (tx) => fn(tx));
    },
    async seed(connection, seedFn) {
      await seedFn(connection.client);
    },
  };
}

function buildMongoUrl(c: {
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
}): string {
  const host = c.host ?? "localhost";
  const port = c.port ?? 27017;
  const auth = c.username
    ? `${encodeURIComponent(c.username)}${c.password ? `:${encodeURIComponent(c.password)}` : ""}@`
    : "";
  return `mongodb://${auth}${host}:${port}/${c.database ?? ""}`;
}

/** Seed support through Mongoose. */
export async function seedMongoose(
  connection: DatabaseConnection<Connection>,
  seedFn: (conn: Connection) => Promise<void>,
): Promise<void> {
  await seedFn(connection.client);
}

export type { Connection as MongooseConnection, ClientSession };
