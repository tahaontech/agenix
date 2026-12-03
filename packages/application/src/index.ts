import { loadConfig, mergeConfig, type ConfigMap, type ConfigSource, type z } from "@agenix/config";
import type { RuntimeAdapter } from "@agenix/core";
import {
  Container,
  describeToken,
  tokenName,
  type Constructor,
  type ProviderDefinition,
  type Token,
} from "@agenix/di";
import { type DiagnosticSink, noopDiagnosticSink } from "@agenix/diagnostics";

/* ------------------------------------------------------------------ *
 * Lifecycle
 * ------------------------------------------------------------------ */

/** Application lifecycle hooks. Implemented by providers / controllers / modules. */
export interface LifecycleHooks {
  /** Called once after the container is built. */
  onInit?(): void | Promise<void>;
  /** Called when the application starts. */
  onStart?(): void | Promise<void>;
  /** Called when the application stops (before destroy). */
  onStop?(): void | Promise<void>;
  /** Called when the application is destroyed. */
  onDestroy?(): void | Promise<void>;
}

/** Lifecycle state of an {@link Application}. */
export type ApplicationState =
  | "created"
  | "initializing"
  | "initialized"
  | "starting"
  | "started"
  | "stopping"
  | "stopped"
  | "destroying"
  | "destroyed";

/* ------------------------------------------------------------------ *
 * Modules
 * ------------------------------------------------------------------ */

/** Reference to a module: inline definition or name (must be registered). */
export type ModuleRef = ModuleDefinition | string;

/** A named export from a module. */
export type ModuleExport = Token<unknown> | ModuleDefinition;

/** Statically-inspectable module metadata. */
export interface ModuleDefinition {
  /** Unique module name. */
  readonly name: string;
  /** Modules this module depends on. */
  readonly imports: readonly ModuleRef[];
  /** Providers owned by this module. */
  readonly providers: readonly ProviderDefinition[];
  /** Tokens (and re-exported modules) available to importers. */
  readonly exports: readonly ModuleExport[];
  /** Controller classes owned by this module. */
  readonly controllers: readonly Constructor<unknown>[];
}

/** Input to {@link defineModule}. */
export interface ModuleMetadata {
  readonly name?: string;
  readonly imports?: readonly ModuleRef[];
  readonly providers?: readonly ProviderDefinition[];
  readonly exports?: readonly ModuleExport[];
  readonly controllers?: readonly Constructor<unknown>[];
}

/** Define a statically-inspectable module. Does not execute application code. */
export function defineModule(metadata: ModuleMetadata): ModuleDefinition {
  return Object.freeze({
    name: metadata.name ?? "(anonymous-module)",
    imports: Object.freeze([...(metadata.imports ?? [])]),
    providers: Object.freeze([...(metadata.providers ?? [])]),
    exports: Object.freeze([...(metadata.exports ?? [])]),
    controllers: Object.freeze([...(metadata.controllers ?? [])]),
  });
}

/* ------------------------------------------------------------------ *
 * Application definition
 * ------------------------------------------------------------------ */

/** Typed application definition for {@link defineApp}. */
export interface ApplicationDefinition<C = unknown> {
  readonly name: string;
  readonly modules?: readonly ModuleDefinition[];
  readonly runtime?: RuntimeAdapter;
  readonly diagnostics?: DiagnosticSink;
  /** Base config merged before validation. */
  readonly config?: ConfigMap;
  /** Zod schema validating merged config. */
  readonly configSchema?: z.ZodType<C>;
  /** Additional config sources (merged, later wins), validated by `configSchema`. */
  readonly configSources?: readonly ConfigSource[];
  /** Application-level providers (in addition to module providers). */
  readonly providers?: readonly ProviderDefinition[];
}

/** Define a typed application. */
export function defineApp<C = unknown>(
  definition: ApplicationDefinition<C>,
): ApplicationDefinition<C> {
  return definition;
}

/** Options for {@link createApplication}. */
export interface ApplicationOptions<C = unknown> extends ApplicationDefinition<C> {
  /** Pre-populated dependency injection container. */
  readonly container?: Container;
}

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

/** Module dependency validation failure. */
export class ModuleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModuleValidationError";
  }
}

/** Circular dependency (module import or provider) detected. */
export class CircularDependencyError extends Error {
  readonly path: readonly string[];
  constructor(path: readonly string[]) {
    super(`Circular dependency detected: ${path.join(" -> ")}`);
    this.name = "CircularDependencyError";
    this.path = [...path];
  }
}

/** Requested provider token has no registration. */
export class MissingProviderError extends Error {
  readonly token: string;
  constructor(token: string) {
    super(`Missing provider for token: ${token}`);
    this.name = "MissingProviderError";
    this.token = token;
  }
}

/** Same provider token registered more than once. */
export class AmbiguousProviderError extends Error {
  readonly token: string;
  constructor(token: string) {
    super(`Ambiguous provider for token: ${token} (registered more than once)`);
    this.name = "AmbiguousProviderError";
    this.token = token;
  }
}

/* ------------------------------------------------------------------ *
 * Module graph validation
 * ------------------------------------------------------------------ */

/** Collect + order modules (dependencies first), detect circular imports + duplicates. */
function compileModuleGraph(roots: readonly ModuleDefinition[]): readonly ModuleDefinition[] {
  const byName = new Map<string, ModuleDefinition>();

  const addModule = (m: ModuleDefinition): void => {
    const existing = byName.get(m.name);
    if (existing !== undefined && existing !== m)
      throw new ModuleValidationError(`Conflicting module name: ${m.name}`);
    if (existing === undefined) byName.set(m.name, m);
  };

  for (const m of roots) addModule(m);

  // inline-imported modules + name references
  for (const m of [...byName.values()]) {
    for (const ref of m.imports) {
      if (typeof ref === "string") {
        if (!byName.has(ref))
          throw new ModuleValidationError(`Module "${m.name}" imports unknown module "${ref}"`);
      } else {
        addModule(ref);
      }
    }
  }
  // resolve name references now that all are registered
  for (const m of [...byName.values()]) {
    for (const ref of m.imports) {
      if (typeof ref === "string" && !byName.has(ref)) {
        throw new ModuleValidationError(`Module "${m.name}" imports unknown module "${ref}"`);
      }
    }
  }

  const ordered: ModuleDefinition[] = [];
  const state = new Map<string, "visiting" | "done">();
  const path: string[] = [];

  const dfs = (m: ModuleDefinition): void => {
    const s = state.get(m.name);
    if (s === "done") return;
    if (s === "visiting") throw new CircularDependencyError([...path, m.name]);
    state.set(m.name, "visiting");
    path.push(m.name);
    for (const ref of m.imports) {
      const target = typeof ref === "string" ? byName.get(ref) : byName.get(ref.name);
      if (target !== undefined) dfs(target);
    }
    path.pop();
    state.set(m.name, "done");
    ordered.push(m);
  };

  for (const m of byName.values()) dfs(m);
  return ordered;
}

/* ------------------------------------------------------------------ *
 * Application
 * ------------------------------------------------------------------ */

interface ProviderEntry {
  readonly token: string | symbol;
  readonly tokenLabel: string;
  readonly definition: ProviderDefinition;
  readonly module: string;
}

/** Runtime-neutral application root. */
export class Application<C = unknown> {
  readonly name: string;
  readonly container: Container;
  readonly diagnostics: DiagnosticSink;
  readonly runtime: RuntimeAdapter | undefined;

  private currentState: ApplicationState = "created";
  private readonly definition: ApplicationOptions<C>;
  private readonly lifecycleOrder: unknown[] = [];
  private readonly moduleOrder: ModuleDefinition[] = [];
  private readonly providerEntries: ProviderEntry[] = [];
  private configValue: C = {} as C;

  constructor(options: ApplicationOptions<C>) {
    this.name = options.name;
    this.container = options.container ?? new Container();
    this.diagnostics = options.diagnostics ?? noopDiagnosticSink;
    this.runtime = options.runtime;
    this.definition = options;
    this.configValue = (options.config ?? {}) as C;
  }

  /** Current lifecycle state. */
  get state(): ApplicationState {
    return this.currentState;
  }

  /** Validated application configuration. */
  get config(): C {
    return this.configValue;
  }

  /** Registered modules in dependency order. */
  get modules(): readonly ModuleDefinition[] {
    return [...this.moduleOrder];
  }

  /** Create an application-scoped request scope for per-request providers. */
  createRequestScope(): Container {
    return this.container.createScope();
  }

  /** Resolve a token from the application scope or a provided request scope. */
  resolve<T>(key: Token<T>, scope?: Container): T {
    return (scope ?? this.container).resolve<T>(key);
  }

  /* --- Lifecycle ------------------------------------------------- */

  /** Build module graph + register providers + `onInit`. */
  async init(): Promise<void> {
    if (this.currentState !== "created") return;
    this.currentState = "initializing";

    try {
      await this.doInit();
      this.currentState = "initialized";
    } catch (error) {
      // reset so a corrected retry can re-run; clear partial state
      this.currentState = "created";
      this.lifecycleOrder.length = 0;
      this.moduleOrder.length = 0;
      this.providerEntries.length = 0;
      throw error;
    }
  }

  private async doInit(): Promise<void> {
    // Validate + order modules (metadata only; no application code executed).
    const ordered = compileModuleGraph(this.definition.modules ?? []);
    this.moduleOrder.push(...ordered);

    const entries: ProviderEntry[] = [];
    const push = (definition: ProviderDefinition, module: string): void => {
      const token = tokenName(definition.token);
      const label = describeToken(definition.token);
      if (entries.some((e) => e.token === token)) throw new AmbiguousProviderError(label);
      entries.push({ token, tokenLabel: label, definition, module });
    };

    for (const def of this.definition.providers ?? []) push(def, "<application>");
    for (const module of this.moduleOrder) {
      for (const def of module.providers) push(def, module.name);
      for (const controller of module.controllers) {
        const token = controller.name;
        if (entries.some((e) => e.token === token)) throw new AmbiguousProviderError(token);
        entries.push({
          token,
          tokenLabel: token,
          definition: { kind: "class", token: controller, useClass: controller },
          module: module.name,
        });
      }
    }
    this.providerEntries.push(...entries);

    validateModuleExports(this.moduleOrder, entries);
    validateProviderGraph(entries);

    for (const e of entries) this.container.registerProvider(e.definition);

    this.configValue = (await loadApplicationConfig(this.definition)) as C;

    // Resolve app-scoped providers + collect lifecycle targets (deterministic order).
    for (const e of entries) {
      if (e.definition.lifetime === "scoped") continue;
      const instance: unknown = this.container.resolve<unknown>(e.token);
      this.lifecycleOrder.push(instance);
    }
    for (const m of this.moduleOrder) this.lifecycleOrder.push(m);

    for (const target of this.lifecycleOrder) await callHook(target, "onInit");
  }

  /** Start the application (`onInit` then `onStart`). */
  async start(): Promise<void> {
    if (this.currentState === "started") return;
    if (this.currentState === "created") await this.init();
    this.currentState = "starting";
    for (const target of this.lifecycleOrder) await callHook(target, "onStart");
    this.currentState = "started";
  }

  /** Stop the application (`onStop`, reverse order). */
  async stop(): Promise<void> {
    if (this.currentState === "stopped" || this.currentState === "destroyed") return;
    this.currentState = "stopping";
    for (const target of [...this.lifecycleOrder].reverse()) await callHook(target, "onStop");
    this.currentState = "stopped";
  }

  /** Destroy the application (`onDestroy`, reverse order; dispose container). */
  async destroy(): Promise<void> {
    if (this.currentState === "destroyed") return;
    this.currentState = "destroying";
    for (const target of [...this.lifecycleOrder].reverse()) await callHook(target, "onDestroy");
    await this.container.dispose();
    this.currentState = "destroyed";
  }

  /** Graceful shutdown: `stop()` then `destroy()`. Deterministic + idempotent. */
  async shutdown(): Promise<void> {
    await this.stop();
    await this.destroy();
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function callHook(target: unknown, hook: keyof LifecycleHooks): Promise<void> {
  if (!isRecord(target)) return;
  const fn = target[hook];
  if (typeof fn === "function") {
    await (fn as () => void | Promise<void>).call(target);
  }
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

function isModuleExportToken(exp: ModuleExport): exp is Token<unknown> {
  return typeof exp === "string" || typeof exp === "symbol" || typeof exp === "function";
}

function validateModuleExports(
  modules: readonly ModuleDefinition[],
  entries: readonly ProviderEntry[],
): void {
  const provided = new Set<string | symbol>(entries.map((e) => e.token));
  const byName = new Map(modules.map((m) => [m.name, m]));

  // module-level provided tokens (own + re-exported)
  const exported = new Map<string, Set<string | symbol>>();
  const collectExported = (m: ModuleDefinition, seen: Set<string>): Set<string | symbol> => {
    const cached = exported.get(m.name);
    if (cached !== undefined) return cached;
    if (seen.has(m.name)) return new Set();
    seen.add(m.name);
    const own = new Set<string | symbol>();
    for (const p of m.providers) own.add(tokenName(p.token));
    for (const c of m.controllers) own.add(c.name);
    for (const exp of m.exports) {
      if (isModuleExportToken(exp)) {
        own.add(tokenName(exp));
      } else {
        const target = byName.get(exp.name);
        if (target !== undefined) for (const t of collectExported(target, seen)) own.add(t);
      }
    }
    exported.set(m.name, own);
    return own;
  };
  for (const m of modules) collectExported(m, new Set());

  for (const m of modules) {
    for (const exp of m.exports) {
      if (!isModuleExportToken(exp)) continue; // re-exported module handled by collectExported
      const key = tokenName(exp);
      const providedHere =
        m.providers.some((p) => tokenName(p.token) === key) ||
        m.controllers.some((c) => c.name === key);
      if (!providedHere && !provided.has(key)) {
        throw new ModuleValidationError(
          `Module "${m.name}" exports unknown token ${describeToken(exp)}`,
        );
      }
    }
  }
}

function validateProviderGraph(entries: readonly ProviderEntry[]): void {
  const registered = new Set<string | symbol>(entries.map((e) => e.token));

  for (const e of entries) {
    if (e.definition.kind === "class" && e.definition.inject !== undefined) {
      for (const dep of e.definition.inject) {
        if (!registered.has(tokenName(dep))) throw new MissingProviderError(describeToken(dep));
      }
    }
  }

  const edges = new Map<string | symbol, (string | symbol)[]>();
  for (const e of entries) {
    if (e.definition.kind === "class" && e.definition.inject !== undefined) {
      edges.set(
        e.token,
        e.definition.inject.map((t) => tokenName(t)),
      );
    }
  }

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string | symbol, number>();
  const stack: (string | symbol)[] = [];
  const visit = (node: string | symbol): void => {
    const c = color.get(node) ?? WHITE;
    if (c === GRAY) {
      const i = stack.indexOf(node);
      throw new CircularDependencyError([
        ...stack.slice(i === -1 ? 0 : i).map((t) => String(t)),
        String(node),
      ]);
    }
    if (c === BLACK) return;
    color.set(node, GRAY);
    stack.push(node);
    for (const next of edges.get(node) ?? []) if (registered.has(next)) visit(next);
    stack.pop();
    color.set(node, BLACK);
  };
  for (const node of registered) visit(node);
}

/* ------------------------------------------------------------------ *
 * Config
 * ------------------------------------------------------------------ */

async function loadApplicationConfig<C>(definition: ApplicationOptions<C>): Promise<unknown> {
  const base: ConfigMap = definition.config ?? {};
  const sources = definition.configSources ?? [];
  const schema = definition.configSchema;
  if (schema === undefined) {
    const loaded = await Promise.all(sources.map((s) => Promise.resolve(s.load())));
    return mergeConfig(base, ...loaded);
  }
  return loadConfig(schema, sources, base);
}

/* ------------------------------------------------------------------ *
 * Factory
 * ------------------------------------------------------------------ */

/** Create an {@link Application}. */
export function createApplication<C = unknown>(options: ApplicationOptions<C>): Application<C> {
  return new Application<C>(options);
}
