import {
  asClass,
  asFunction,
  asValue,
  createContainer,
  InjectionMode,
  Lifetime as AwilixLifetime,
  type AwilixContainer,
  type BuildResolver,
  type Constructor as AwilixConstructor,
  type LifetimeType,
  type Resolver,
} from "awilix";

/**
 * A unique key identifying a dependency.
 *
 * Use a string/symbol for interface-style tokens, or a class constructor.
 */
export type Token<T> = string | symbol | Constructor<T>;

/** A class constructor usable as an injection token. */
export type Constructor<T> = new (...args: never[]) => T;

/** Lifetime of a registered dependency. */
export type Lifetime = "singleton" | "transient" | "scoped";

/** Factory producing a dependency value; receives the resolving scope. */
export type Provider<T> = (container: Container) => T;

/** Factory provider signature. Receives the resolving scope. */
export type FactoryProvider<T> = (container: Container) => T;

/** Create a unique symbol token. */
export function token<T>(name: string): Token<T> {
  return Symbol(name);
}

/* ------------------------------------------------------------------ *
 * Provider definitions (class / value / factory)
 * ------------------------------------------------------------------ */

/** Common fields for providers. */
export interface ProviderBase<T> {
  /** Injection token this provider registers. */
  readonly token: Token<T>;
  /** Lifetime. Defaults to `singleton`. */
  readonly lifetime?: Lifetime;
}

/** Class provider: `useClass` is constructed with injected dependencies. */
export interface ClassProvider<T> extends ProviderBase<T> {
  readonly kind: "class";
  readonly useClass: Constructor<T>;
  /**
   * Explicit constructor-injection tokens. When set, `useClass` is constructed
   * as `new useClass(...inject.map((t) => scope.resolve(t)))`. When unset,
   * Awilix constructor injection (PROXY) is used.
   */
  readonly inject?: readonly Token<unknown>[];
}

/** Value provider: `useValue` is returned as-is. */
export interface ValueProvider<T> extends ProviderBase<T> {
  readonly kind: "value";
  readonly useValue: T;
}

/** Factory provider: `useFactory` builds the value. */
export interface FactoryProviderDefinition<T> extends ProviderBase<T> {
  readonly kind: "factory";
  readonly useFactory: FactoryProvider<T>;
}

/** A provider definition in a module's `providers`. */
export type ProviderDefinition<T = unknown> =
  ClassProvider<T> | ValueProvider<T> | FactoryProviderDefinition<T>;

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

/** A provider token cannot be resolved. */
export class MissingProviderError extends Error {
  readonly token: string;
  constructor(token: string, message?: string) {
    super(message ?? `No registration for token: ${token} (missing provider)`);
    this.name = "MissingProviderError";
    this.token = token;
  }
}

/** Two providers register the same token. */
export class AmbiguousProviderError extends Error {
  readonly token: string;
  constructor(token: string, message?: string) {
    super(message ?? `Ambiguous provider for token: ${token} (registered more than once)`);
    this.name = "AmbiguousProviderError";
    this.token = token;
  }
}

/** A dependency cycle was detected. */
export class CircularDependencyError extends Error {
  readonly path: readonly string[];
  constructor(path: readonly string[]) {
    super(`Circular dependency detected: ${path.join(" -> ")}`);
    this.name = "CircularDependencyError";
    this.path = [...path];
  }
}

/* ------------------------------------------------------------------ *
 * Container (Awilix-backed framework API)
 * ------------------------------------------------------------------ */

const LIFETIME_MAP: Record<Lifetime, LifetimeType> = {
  singleton: AwilixLifetime.SINGLETON,
  scoped: AwilixLifetime.SCOPED,
  transient: AwilixLifetime.TRANSIENT,
};

/** Re-exported Awilix lifetimes + injection mode for advanced use. */
export { AwilixLifetime, InjectionMode };

/**
 * Stable framework-level DI API backed by **Awilix**.
 *
 * - Application-scoped container + `createScope()` request scopes.
 * - Awilix `strict` mode: request-scoped (`scoped`) dependencies cannot leak
 *   into `singleton`s.
 * - `singleton` / `scoped` / `transient`.
 * - PROXY constructor injection; explicit token `inject`; registration
 *   factories.
 */
export class Container {
  private readonly inner: AwilixContainer;

  constructor(inner?: AwilixContainer) {
    this.inner =
      inner ??
      createContainer({
        injectionMode: InjectionMode.PROXY,
        strict: true,
      });
  }

  /** Wrap an existing Awilix scope. */
  static wrap(cradle: AwilixContainer): Container {
    return new Container(cradle);
  }

  /** Underlying Awilix container (escape hatch). */
  get awilix(): AwilixContainer {
    return this.inner;
  }

  /* --- Milestone 1 compatibility --------------------------------- */

  /** Register a provider. Defaults to singleton lifetime. */
  register<T>(key: Token<T>, provider: Provider<T>, lifetime: Lifetime = "singleton"): this {
    this.registerProvider({
      kind: "factory",
      token: key,
      useFactory: (scope) => provider(scope),
      lifetime,
    });
    return this;
  }

  /** Register a pre-constructed value (singleton). */
  registerValue<T>(key: Token<T>, value: T): this {
    this.registerProvider({ kind: "value", token: key, useValue: value });
    return this;
  }

  /** Register a factory. Defaults to transient lifetime. */
  registerFactory<T>(
    key: Token<T>,
    provider: FactoryProvider<T>,
    lifetime: Lifetime = "transient",
  ): this {
    this.registerProvider({ kind: "factory", token: key, useFactory: provider, lifetime });
    return this;
  }

  /** Whether a token has been registered. */
  has<T>(key: Token<T>): boolean {
    return this.inner.hasRegistration(keyOf(key));
  }

  /** Resolve a registered dependency. Throws {@link MissingProviderError} if unregistered. */
  resolve<T>(key: Token<T>): T {
    const name = keyOf(key);
    if (!this.inner.hasRegistration(name)) {
      throw new MissingProviderError(describeToken(key));
    }
    try {
      return this.inner.resolve<T>(name);
    } catch (error) {
      throw translateAwilix(error, describeToken(key));
    }
  }

  /* --- Milestone 2 ------------------------------------------------ */

  /** Register a {@link ProviderDefinition}. */
  registerProvider<T>(definition: ProviderDefinition<T>): this {
    const name = keyOf(definition.token);
    const resolver = buildResolver(definition);
    const configured =
      definition.kind === "value"
        ? resolver
        : (resolver as BuildResolver<T>).setLifetime(
            LIFETIME_MAP[definition.lifetime ?? "singleton"],
          );
    this.inner.register(name, configured);
    return this;
  }

  /** Register a class provider. */
  registerClass<T>(
    key: Token<T>,
    useClass: Constructor<T>,
    options: { lifetime?: Lifetime; inject?: readonly Token<unknown>[] } = {},
  ): this {
    return this.registerProvider({
      kind: "class",
      token: key,
      useClass,
      ...(options.lifetime !== undefined ? { lifetime: options.lifetime } : {}),
      ...(options.inject !== undefined ? { inject: options.inject } : {}),
    });
  }

  /** Resolve if registered, else `undefined`. */
  resolveOptional<T>(key: Token<T>): T | undefined {
    return this.has(key) ? this.resolve<T>(key) : undefined;
  }

  /** Create a request scope (child container). Scoped services are per-scope. */
  createScope(): Container {
    return Container.wrap(this.inner.createScope());
  }

  /** Dispose this container + children, clearing caches (graceful shutdown). */
  async dispose(): Promise<void> {
    await this.inner.dispose();
  }

  /** All registered token names. */
  registeredTokens(): readonly string[] {
    return Object.keys(this.inner.registrations).map(String);
  }
}

function buildResolver<T>(definition: ProviderDefinition<T>): Resolver<T> | BuildResolver<T> {
  switch (definition.kind) {
    case "value":
      return asValue(definition.useValue);
    case "factory":
      return asFunctionScoped((container) => definition.useFactory(Container.wrap(container)));
    case "class": {
      if (definition.inject !== undefined) {
        const inject = definition.inject;
        const Ctor = definition.useClass;
        return asFunctionScoped(
          (container) =>
            new Ctor(...(inject.map((t) => container.resolve<unknown>(keyOf(t))) as never[])),
        );
      }
      return asClass(definition.useClass as AwilixConstructor<T>, {
        injectionMode: InjectionMode.PROXY,
      });
    }
  }
}

/**
 * `asFunction` variant that hands the callback the **AwilixContainer** (not just
 * `container.cradle`) so registration factories can resolve dynamically.
 */
function asFunctionScoped<T>(
  fn: (container: AwilixContainer) => T,
): Resolver<T> & BuildResolver<T> {
  let container: AwilixContainer | undefined;
  return asFunction(() => fn(requireContainer(container)), {
    injector: (c) => {
      container = c;
      return {};
    },
  });
}

function requireContainer(container: AwilixContainer | undefined): AwilixContainer {
  if (container === undefined)
    throw new Error("Awilix container not available during factory resolution");
  return container;
}

function keyOf(token: Token<unknown>): string | symbol {
  if (typeof token === "string" || typeof token === "symbol") return token;
  return token.name;
}

/** Normalized registration key (string | symbol) for a token. */
export function tokenName(token: Token<unknown>): string | symbol {
  return keyOf(token);
}

/** Human-readable token name for error messages. */
export function describeToken(key: Token<unknown> | string | symbol): string {
  if (typeof key === "symbol") return key.toString();
  if (typeof key === "string") return JSON.stringify(key);
  return key.name || "(anonymous constructor)";
}

function translateAwilix(error: unknown, token: string): Error {
  if (error instanceof Error) {
    const message = error.message;
    if (/cyclic|circular/i.test(message)) {
      return new CircularDependencyError([token, "...", token]);
    }
    if (/could not resolve|unknown registration|no registration/i.test(message)) {
      return new MissingProviderError(token, message);
    }
    return error;
  }
  return new Error(String(error));
}

/* Re-exported provider constructors (framework API over Awilix). */
export function classProvider<T>(
  token: Token<T>,
  useClass: Constructor<T>,
  options: { lifetime?: Lifetime; inject?: readonly Token<unknown>[] } = {},
): ClassProvider<T> {
  return {
    kind: "class",
    token,
    useClass,
    ...(options.lifetime !== undefined ? { lifetime: options.lifetime } : {}),
    ...(options.inject !== undefined ? { inject: options.inject } : {}),
  };
}

export function valueProvider<T>(token: Token<T>, useValue: T): ValueProvider<T> {
  return { kind: "value", token, useValue };
}

export function factoryProvider<T>(
  token: Token<T>,
  useFactory: FactoryProvider<T>,
  lifetime: Lifetime = "singleton",
): FactoryProviderDefinition<T> {
  return { kind: "factory", token, useFactory, lifetime };
}
