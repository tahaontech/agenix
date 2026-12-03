/**
 * @agenix/database — database adapter registry + runtime-neutral persistence.
 *
 * Integrates existing ORMs. Does NOT implement a custom ORM or universal query
 * language. **Native inferred client type is preserved** (`DatabaseConnection<TClient>`).
 *
 * @security Credentials/connection strings are NEVER exposed to agent context;
 * `describeConnection()` / `metadata()` return redacted {@link DatabaseMetadata}.
 */

import type { Container } from "@agenix/di";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/** Database engine. */
export type DatabaseEngine =
  "sqlite" | "postgresql" | "mysql" | "mariadb" | "mongodb" | (string & {});
/** Runtime. */
export type DatabaseRuntime = "node" | "bun" | "deno" | "workerd" | "edge" | (string & {});
/** ORM/integration name. */
export type AdapterName = "drizzle" | "mongoose" | "mikro-orm" | "prisma" | (string & {});

// ---------------------------------------------------------------------------
// Capabilities
// ---------------------------------------------------------------------------

/** Migration capabilities. */
export interface MigrationCapabilities {
  readonly supported: boolean;
  /** e.g. "drizzle-kit", "mongoose", "mikro-orm", "prisma-migrate". */
  readonly tool?: string;
  /** CLI command hint (no credentials). */
  readonly cli?: string;
  readonly apply?: boolean;
  readonly rollback?: boolean;
  readonly status?: boolean;
  readonly generate?: boolean;
  /** Seed support through ORM. */
  readonly seed?: boolean;
}

/** Schema inspection capabilities. */
export interface SchemaInspectionCapabilities {
  readonly supported: boolean;
  /** Tables/collections. */
  readonly tables: boolean;
  readonly columns: boolean;
  readonly indexes: boolean;
  readonly relations: boolean;
  readonly constraints: boolean;
  /** "agent-tool" metadata safe. */
  readonly agentMetadata: boolean;
}

/** Transaction capabilities. */
export interface TransactionCapabilities {
  readonly supported: boolean;
  readonly nested?: boolean;
  readonly savepoints?: boolean;
  readonly isolationLevels?: readonly string[];
  /** Sessions (MongoDB). */
  readonly sessions?: boolean;
  /** Requires replica set (MongoDB transactions). */
  readonly requiresReplicaSet?: boolean;
}

/** Connection pooling capabilities. */
export interface PoolingCapabilities {
  readonly supported: boolean;
  readonly min?: number;
  readonly max?: number;
}

/** Adapter capabilities. */
export interface DatabaseCapabilities {
  readonly migration: MigrationCapabilities;
  readonly schemaInspection: SchemaInspectionCapabilities;
  readonly transactions: TransactionCapabilities;
  readonly pooling: PoolingCapabilities;
  readonly nativeClient: boolean;
  readonly sql: boolean;
  readonly nosql: boolean;
}

// ---------------------------------------------------------------------------
// Metadata (agent-safe; NO credentials/connection strings)
// ---------------------------------------------------------------------------

/** Agent-safe database metadata. **Never** includes credentials. */
export interface DatabaseMetadata {
  readonly connection: string;
  readonly adapter: AdapterName;
  readonly engine: DatabaseEngine;
  readonly runtime: DatabaseRuntime;
  readonly supportedRuntimes: readonly DatabaseRuntime[];
  readonly capabilities: DatabaseCapabilities;
  readonly healthy: boolean;
  /** Schema metadata (tables/collections), agent-safe. */
  readonly schema?: SchemaMetadata;
  /** Redacted — never credentials. */
  readonly redacted: true;
}

export interface SchemaMetadata {
  readonly tables: readonly TableMetadata[];
}

export interface TableMetadata {
  readonly name: string;
  readonly schema?: string;
  readonly type: "table" | "view" | "collection";
  readonly columns?: readonly ColumnMetadata[];
  readonly indexes?: readonly IndexMetadata[];
}

export interface ColumnMetadata {
  readonly name: string;
  readonly type: string;
  readonly nullable?: boolean;
  readonly primaryKey?: boolean;
  readonly default?: string;
}

export interface IndexMetadata {
  readonly name: string;
  readonly unique: boolean;
  readonly columns: readonly string[];
}

/** Connection string keys that must NEVER reach agent context. */
export const SECRET_KEYS = [
  "password",
  "pass",
  "pwd",
  "secret",
  "token",
  "apikey",
  "api_key",
  "credentials",
  "auth",
  "user",
  "username",
  "connectionString",
  "url",
  "uri",
  "host",
  "port",
  "database",
  "db",
] as const;

/** Redact secrets from an arbitrary object (deep). */
export function redactSecrets<T>(value: T): T {
  if (Array.isArray(value)) return (value as unknown[]).map((v) => redactSecrets(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (SECRET_KEYS.some((s) => lower.includes(s.toLowerCase()))) {
        out[k] = "[redacted]";
      } else {
        out[k] = redactSecrets(v);
      }
    }
    return out as T;
  }
  if (typeof value === "string" && looksLikeConnectionString(value))
    return "[redacted]" as unknown as T;
  return value;
}

const CONNECTION_PATTERN =
  /^(postgres(ql)?|mysql|mariadb|mongodb(\+srv)?|sqlite|libsql|file):\/\//i;
function looksLikeConnectionString(value: string): boolean {
  return CONNECTION_PATTERN.test(value) || /\/\/[^@\s]+@[^@\s]+/.test(value);
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Single named connection configuration. */
export interface DatabaseConnectionConfig {
  /** Engine. */
  readonly engine: DatabaseEngine;
  /** Adapter name. */
  readonly adapter: AdapterName;
  /** Connection string/URL (NOT exposed to agent context). */
  readonly url?: string;
  /** Host (NOT exposed). */
  readonly host?: string;
  readonly port?: number;
  readonly database?: string;
  readonly username?: string;
  readonly password?: string;
  /** SQLite file path. */
  readonly filename?: string;
  /** `":memory:"` SQLite. */
  readonly memory?: boolean;
  /** Pool sizing where supported. */
  readonly pool?: { readonly min?: number; readonly max?: number };
  /** ORM-specific passthrough (NOT exposed to agent context). */
  readonly options?: Record<string, unknown>;
  /** Per-connection env prefix. */
  readonly envPrefix?: string;
}

/** Multiple named connections + default. */
export interface DatabaseConfig {
  readonly default?: string;
  readonly connections: Readonly<Record<string, DatabaseConnectionConfig>>;
}

// ---------------------------------------------------------------------------
// Connection + Adapter
// ---------------------------------------------------------------------------

/** Active connection. **Preserves native inferred client type** `TClient`. */
export interface DatabaseConnection<TClient = unknown> {
  readonly name: string;
  readonly engine: DatabaseEngine;
  readonly adapter: AdapterName;
  /** Native ORM client (NOT serialized; no credentials in agent context). */
  readonly client: TClient;
  /** Native transaction context (ORM-native; not universal). */
  readonly raw: unknown;
}

/** Context passed to transactions. */
export interface TransactionContext<TClient = unknown> {
  readonly connection: string;
  /** Native transactional client (e.g. Drizzle tx, Mongoose session, MikroORM em.fork, Prisma tx). */
  readonly client: TClient;
}

/** A database adapter. `TClient` is the native inferred ORM client. */
export interface DatabaseAdapter<TClient = unknown> {
  /** Adapter name. */
  readonly name: AdapterName;
  /** Supported database engines. */
  readonly supportedEngines: readonly DatabaseEngine[];
  /** Supported runtimes (explicitly; not assumed identical). */
  readonly supportedRuntimes: readonly DatabaseRuntime[];
  /** Capabilities. */
  readonly capabilities: DatabaseCapabilities;
  /** Initialize connection. */
  connect(
    config: DatabaseConnectionConfig,
    context: AdapterContext,
  ): Promise<DatabaseConnection<TClient>>;
  /** Shutdown connection. */
  shutdown(connection: DatabaseConnection<TClient>): Promise<void>;
  /** Health check. */
  healthCheck(connection: DatabaseConnection<TClient>): Promise<boolean>;
  /** Migration capabilities + execution. */
  readonly migrations: AdapterMigrations;
  /** Schema inspection (agent-safe metadata; no creds). */
  inspectSchema(connection: DatabaseConnection<TClient>): Promise<SchemaMetadata>;
  /** Native transaction. */
  transaction<T>(
    connection: DatabaseConnection<TClient>,
    fn: (tx: TransactionContext<TClient>) => Promise<T>,
  ): Promise<T>;
  /** Seed support (through ORM). */
  seed?(
    connection: DatabaseConnection<TClient>,
    seedFn: (client: TClient) => Promise<void>,
  ): Promise<void>;
}

export interface AdapterMigrations {
  readonly capabilities: MigrationCapabilities;
  /** Apply migrations. */
  migrate?(
    connection: DatabaseConnection<unknown>,
    options?: { readonly name?: string },
  ): Promise<MigrationResult>;
  /** Rollback last migration. */
  rollback?(connection: DatabaseConnection<unknown>): Promise<MigrationResult>;
  /** Migration status. */
  status?(connection: DatabaseConnection<unknown>): Promise<MigrationResult>;
  /** Generate migration. */
  generate?(options?: { readonly name?: string }): Promise<MigrationResult>;
}

export interface MigrationResult {
  readonly ok: boolean;
  readonly applied?: readonly string[];
  readonly message?: string;
}

export interface AdapterContext {
  /** Framework DI container (optional integration). */
  readonly container?: Container;
  readonly runtime?: DatabaseRuntime;
  /** Resolved connection name. */
  readonly name: string;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** Database adapter registry. */
export class DatabaseAdapterRegistry {
  readonly #adapters = new Map<string, DatabaseAdapter<unknown>>();

  register<TClient>(adapter: DatabaseAdapter<TClient>): void {
    this.#adapters.set(adapter.name, adapter);
  }

  has(name: string): boolean {
    return this.#adapters.has(name);
  }

  get<TClient = unknown>(name: string): DatabaseAdapter<TClient> {
    const adapter = this.#adapters.get(name);
    if (!adapter)
      throw new DatabaseError(
        `Unknown database adapter "${name}". Registered: ${[...this.#adapters.keys()].join(", ") || "(none)"}.`,
        "UNKNOWN_ADAPTER",
      );
    return adapter as DatabaseAdapter<TClient>;
  }

  list(): readonly DatabaseAdapter<unknown>[] {
    return [...this.#adapters.values()];
  }
}

export const globalDatabaseAdapters = new DatabaseAdapterRegistry();

// ---------------------------------------------------------------------------
// Database manager: multiple named connections + default
// ---------------------------------------------------------------------------

/** Database manager. Multiple named connections + default; native client preserved. */
export class Database {
  readonly #registry: DatabaseAdapterRegistry;
  readonly #connections = new Map<string, DatabaseConnection<unknown>>();
  readonly #adapters = new Map<string, DatabaseAdapter<unknown>>();
  readonly #defaultName: string;

  constructor(config: DatabaseConfig, registry: DatabaseAdapterRegistry = globalDatabaseAdapters) {
    this.#registry = registry;
    this.#defaultName = config.default ?? Object.keys(config.connections)[0] ?? "default";
    this.#pendingConfig = config;
  }

  #pendingConfig?: DatabaseConfig;

  /** Build named connections (does not connect until `connect()`). */
  static async create(
    config: DatabaseConfig,
    registry: DatabaseAdapterRegistry = globalDatabaseAdapters,
    context: Partial<AdapterContext> = {},
  ): Promise<Database> {
    const db = new Database(config, registry);
    await db.connectAll(context);
    return db;
  }

  /** Connect all named connections. */
  async connectAll(context: Partial<AdapterContext> = {}): Promise<void> {
    const config = this.#pendingConfig;
    if (!config) return;
    for (const [name, connConfig] of Object.entries(config.connections)) {
      await this.connect(name, connConfig, context);
    }
  }

  /** Connect a named connection. */
  async connect(
    name: string,
    connConfig: DatabaseConnectionConfig,
    context: Partial<AdapterContext> = {},
  ): Promise<DatabaseConnection<unknown>> {
    const adapter = this.#registry.get(connConfig.adapter);
    const resolved = applyEnvironment(connConfig, name, process.env);
    const connection = await adapter.connect(resolved, {
      name,
      runtime: detectRuntime(),
      ...context,
    });
    this.#connections.set(name, connection);
    this.#adapters.set(name, adapter);
    return connection;
  }

  /** Get named connection (native client preserved). */
  get<TClient = unknown>(name?: string): DatabaseConnection<TClient> {
    const key = name ?? this.#defaultName;
    const connection = this.#connections.get(key);
    if (!connection) throw new DatabaseError(`No active connection "${key}".`, "NO_CONNECTION");
    return connection as DatabaseConnection<TClient>;
  }

  /** Native inferred client of named connection. */
  client<TClient = unknown>(name?: string): TClient {
    return this.get<TClient>(name).client;
  }

  /** Default connection. */
  get default(): DatabaseConnection<unknown> {
    return this.get(this.#defaultName);
  }

  get defaultName(): string {
    return this.#defaultName;
  }

  /** Multiple simultaneous named connections. */
  names(): readonly string[] {
    return [...this.#connections.keys()];
  }

  adapterFor(name?: string): DatabaseAdapter<unknown> {
    const key = name ?? this.#defaultName;
    const adapter = this.#adapters.get(key);
    if (!adapter) throw new DatabaseError(`No adapter for connection "${key}".`, "NO_CONNECTION");
    return adapter;
  }

  /** Run in native transaction on a named connection. */
  async transaction<T>(
    fn: (tx: TransactionContext<unknown>) => Promise<T>,
    name?: string,
  ): Promise<T> {
    const key = name ?? this.#defaultName;
    const adapter = this.adapterFor(key);
    const connection = this.get(key);
    return adapter.transaction(connection, async (tx) =>
      runInTransactionContext({ connection: key, client: tx.client }, () => fn(tx)),
    );
  }

  /** Graceful shutdown of all connections. */
  async close(): Promise<void> {
    const errors: unknown[] = [];
    for (const [name, connection] of [...this.#connections].reverse()) {
      try {
        await this.adapterFor(name).shutdown(connection);
      } catch (error) {
        errors.push(error);
      }
      this.#connections.delete(name);
      this.#adapters.delete(name);
    }
    if (errors.length)
      throw new DatabaseError(`Shutdown error(s): ${errors.length}`, "SHUTDOWN_ERROR");
  }

  /** Health check all connections. */
  async healthCheck(): Promise<Readonly<Record<string, boolean>>> {
    const result: Record<string, boolean> = {};
    await Promise.all(
      [...this.#connections.entries()].map(async ([name, connection]) => {
        try {
          result[name] = await this.adapterFor(name).healthCheck(connection);
        } catch {
          result[name] = false;
        }
      }),
    );
    return result;
  }

  /** Agent-safe metadata for ALL connections (NO credentials). */
  async metadata(): Promise<readonly DatabaseMetadata[]> {
    const out: DatabaseMetadata[] = [];
    for (const [name, connection] of this.#connections.entries()) {
      const adapter = this.adapterFor(name);
      let schema: SchemaMetadata | undefined;
      try {
        schema = await adapter.inspectSchema(connection);
      } catch {
        schema = undefined;
      }
      let healthy: boolean;
      try {
        healthy = await adapter.healthCheck(connection);
      } catch {
        healthy = false;
      }
      out.push(describeConnection(name, connection, adapter, healthy, schema));
    }
    return out;
  }

  /** Register DI bindings (native client + connection + Database). */
  registerDi(container: Container): void {
    container.registerValue("database", this);
    for (const [name, connection] of this.#connections.entries()) {
      container.registerValue(`database.${name}`, connection);
      container.registerValue(`database.${name}.client`, connection.client);
    }
  }
}

/** Agent-safe description of a connection (no credentials). */
export function describeConnection(
  name: string,
  connection: DatabaseConnection<unknown>,
  adapter: DatabaseAdapter<unknown>,
  healthy: boolean,
  schema?: SchemaMetadata,
): DatabaseMetadata {
  return redactSecrets({
    connection: name,
    adapter: adapter.name,
    engine: connection.engine,
    runtime: detectRuntime(),
    supportedRuntimes: adapter.supportedRuntimes,
    capabilities: adapter.capabilities,
    healthy,
    ...(schema ? { schema } : {}),
    redacted: true,
  });
}

// ---------------------------------------------------------------------------
// Environment-based configuration
// ---------------------------------------------------------------------------

export const DEFAULT_ENV_KEYS = {
  url: "DATABASE_URL",
  engine: "DATABASE_ENGINE",
  adapter: "DATABASE_ADAPTER",
  host: "DATABASE_HOST",
  port: "DATABASE_PORT",
  database: "DATABASE_NAME",
  username: "DATABASE_USER",
  password: "DATABASE_PASSWORD",
  filename: "DATABASE_FILENAME",
  poolMax: "DATABASE_POOL_MAX",
} as const;

/** Read env-based config for a named connection (secrets stay server-side). */
export function envConnectionConfig(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  base: Partial<DatabaseConnectionConfig> = {},
): DatabaseConnectionConfig {
  const prefix =
    name === "default" || name === "main"
      ? "DATABASE"
      : `DATABASE_${name.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
  const get = (key: string): string | undefined => env[`${prefix}_${key}`] ?? env[key];
  const url = get("URL");
  const engine =
    (get("ENGINE") as DatabaseEngine | undefined) ?? inferEngine(url) ?? base.engine ?? "sqlite";
  const adapter =
    (get("ADAPTER") as AdapterName | undefined) ?? base.adapter ?? defaultAdapterForEngine(engine);
  const poolMaxRaw = get("POOL_MAX");
  const merged: Record<string, unknown> = { engine, adapter, ...base };
  if (url) merged["url"] = url;
  const host = get("HOST");
  if (host) merged["host"] = host;
  const port = get("PORT");
  if (port) merged["port"] = Number(port);
  const dbName = get("NAME");
  if (dbName) merged["database"] = dbName;
  const user = get("USER");
  if (user) merged["username"] = user;
  const password = get("PASSWORD");
  if (password) merged["password"] = password;
  const filename = get("FILENAME");
  if (filename) merged["filename"] = filename;
  if (poolMaxRaw) merged["pool"] = { max: Number(poolMaxRaw) };
  return stripUndefined(merged) as unknown as DatabaseConnectionConfig;
}

/** Apply environment overrides on top of a connection config. */
export function applyEnvironment(
  config: DatabaseConnectionConfig,
  name: string,
  env: NodeJS.ProcessEnv = process.env,
): DatabaseConnectionConfig {
  const fromEnv = envConnectionConfig(name, env, config);
  return {
    ...config,
    ...stripUndefined(fromEnv),
    engine: fromEnv.engine,
    adapter: fromEnv.adapter,
  };
}

/** Build multi-connection config from environment. */
export function envDatabaseConfig(
  env: NodeJS.ProcessEnv = process.env,
  names: readonly string[] = ["default"],
): DatabaseConfig {
  const connections: Record<string, DatabaseConnectionConfig> = {};
  for (const name of names) connections[name] = envConnectionConfig(name, env);
  return { default: names[0] ?? "default", connections };
}

/** Local SQLite development configuration. */
export function localSqliteConfig(
  filename = "dev.db",
  adapter: AdapterName = "drizzle",
  name = "default",
): DatabaseConfig {
  return {
    default: name,
    connections: {
      [name]: { engine: "sqlite", adapter, filename, memory: filename === ":memory:" },
    },
  };
}

function inferEngine(url?: string): DatabaseEngine | undefined {
  if (!url) return undefined;
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) return "postgresql";
  if (url.startsWith("mysql://") || url.startsWith("mariadb://")) return "mysql";
  if (url.startsWith("mongodb://") || url.startsWith("mongodb+srv://")) return "mongodb";
  if (
    url.startsWith("sqlite://") ||
    url.startsWith("file:") ||
    url.endsWith(".db") ||
    url.endsWith(".sqlite") ||
    url.endsWith(".sqlite3")
  )
    return "sqlite";
  return undefined;
}

function defaultAdapterForEngine(engine: DatabaseEngine): AdapterName {
  if (engine === "mongodb") return "mongoose";
  return "drizzle";
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(value))
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

import { runInTransactionContext } from "./transaction-context";
// ---------------------------------------------------------------------------
// Runtime detection + error
// ---------------------------------------------------------------------------

export function detectRuntime(): DatabaseRuntime {
  const g = globalThis as { Bun?: unknown; Deno?: unknown };
  if (g.Bun) return "bun";
  if (g.Deno) return "deno";
  return "node";
}

/** Database error. Never carries secrets. */
export class DatabaseError extends Error {
  readonly code: string;
  constructor(message: string, code = "DATABASE_ERROR") {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Module integration
// ---------------------------------------------------------------------------

/** Register `@agenix/database` into a `@agenix/application` module. */
export function databaseModule(
  config: DatabaseConfig,
  registry: DatabaseAdapterRegistry = globalDatabaseAdapters,
): {
  readonly name: string;
  readonly providers: readonly {
    readonly provide: string;
    readonly useFactory: () => Promise<Database>;
  }[];
} {
  return {
    name: "database",
    providers: [{ provide: "database", useFactory: () => Database.create(config, registry) }],
  };
}
