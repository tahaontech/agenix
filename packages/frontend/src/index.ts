/** Frontend app registration + typed routes + environment separation. */

/** A typed frontend route. */
export interface FrontendRoute {
  readonly path: string;
  readonly name?: string;
  /** Params schema (Zod-compatible) for typed route params. */
  readonly paramsSchema?: unknown;
  readonly loader?: () => unknown;
}

/** Frontend application definition. */
export interface FrontendApplicationDefinition {
  readonly name: string;
  readonly routes: readonly FrontendRoute[];
  /** Public env only (see {@link PublicEnv}); server-only never reaches the bundle. */
  readonly env?: PublicEnv;
}

/** Public (browser-safe) environment. Only `PUBLIC_*` / `VITE_*` keys are allowed. */
export type PublicEnv = Readonly<Record<string, string | undefined>>;

/**
 * Define a frontend application. Pure; no server-only imports.
 */
export function defineFrontendApp(
  definition: FrontendApplicationDefinition,
): FrontendApplicationDefinition {
  return Object.freeze({ ...definition, routes: Object.freeze([...definition.routes]) });
}

/** Define a typed frontend route. */
export function defineFrontendRoute(route: FrontendRoute): FrontendRoute {
  return Object.freeze({ ...route });
}

/** Prefix for browser-exposed env vars. */
export const PUBLIC_ENV_PREFIXES = ["VITE_", "PUBLIC_"] as const;

/**
 * Split env into public (browser-safe) vs server-only. **Server-only values are
 * never included in frontend bundles**; only keys starting with a
 * {@link PUBLIC_ENV_PREFIXES} prefix are returned.
 */
export function splitPublicEnv(env: Record<string, string | undefined>): {
  public: PublicEnv;
  serverOnlyKeys: readonly string[];
} {
  const pub: Record<string, string | undefined> = {};
  const serverOnly: string[] = [];
  for (const [key, value] of Object.entries(env)) {
    if (PUBLIC_ENV_PREFIXES.some((p) => key.startsWith(p))) pub[key] = value;
    else serverOnly.push(key);
  }
  return { public: pub, serverOnlyKeys: serverOnly };
}

/** Read only browser-safe env. */
export function publicEnv(env: Record<string, string | undefined>): PublicEnv {
  return splitPublicEnv(env).public;
}

/**
 * Guard: throw if a server-only key would be exposed to the frontend.
 */
export function assertNoServerEnvExposed(keys: readonly string[]): void {
  const leaked = keys.filter((k) => !PUBLIC_ENV_PREFIXES.some((p) => k.startsWith(p)));
  if (leaked.length > 0)
    throw new Error(`Server-only env would be exposed to frontend: ${leaked.join(", ")}`);
}
