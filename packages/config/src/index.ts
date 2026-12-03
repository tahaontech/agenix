import { z } from "zod";

/** A scalar configuration value. */
export type ConfigPrimitive = string | number | boolean | null;

/** A JSON-compatible configuration value. */
export type ConfigValue =
  ConfigPrimitive | readonly ConfigValue[] | { readonly [key: string]: ConfigValue };

/** A map of configuration keys to values. */
export interface ConfigMap {
  readonly [key: string]: ConfigValue;
}

/** A named source of configuration values. */
export interface ConfigSource {
  readonly name: string;
  /** Load configuration; may be sync or async. */
  load(): ConfigMap | Promise<ConfigMap>;
}

/** Identity helper for defining a typed config object. */
export function defineConfig(config: ConfigMap): ConfigMap {
  return config;
}

function isPlainObject(
  value: ConfigValue | undefined,
): value is { readonly [key: string]: ConfigValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeValue(base: ConfigValue | undefined, override: ConfigValue): ConfigValue {
  if (isPlainObject(override) && isPlainObject(base)) {
    return mergeMaps(base, override);
  }
  return override;
}

function mergeMaps(
  base: { readonly [key: string]: ConfigValue },
  override: { readonly [key: string]: ConfigValue },
): ConfigMap {
  const result: Record<string, ConfigValue> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = mergeValue(result[key], value);
  }
  return result;
}

/**
 * Deep-merge configuration maps. Later sources win; objects merge recursively;
 * arrays and scalars replace.
 */
export function mergeConfig(...sources: readonly ConfigMap[]): ConfigMap {
  let result: ConfigMap = {};
  for (const source of sources) {
    result = mergeMaps(result, source);
  }
  return result;
}

/** Collect configuration from multiple sources in order, later sources win. */
export async function resolveConfig(sources: readonly ConfigSource[]): Promise<ConfigMap> {
  const maps: ConfigMap[] = [];
  for (const source of sources) {
    maps.push(await source.load());
  }
  return mergeConfig(...maps);
}

/* ------------------------------------------------------------------ *
 * Zod validation
 * ------------------------------------------------------------------ */

/** Zod re-export. */
export { z };

/** Configuration failed schema validation. */
export class ConfigValidationError extends Error {
  readonly issues: readonly z.ZodIssue[];
  constructor(issues: readonly z.ZodIssue[], message?: string) {
    super(
      message ??
        `Invalid configuration:\n${issues.map((i) => `  - ${i.path.join(".") || "<root>"}: ${i.message}`).join("\n")}`,
    );
    this.name = "ConfigValidationError";
    this.issues = [...issues];
  }
}

/** Define a typed configuration schema (Zod). */
export function defineConfigSchema<T>(schema: z.ZodType<T>): z.ZodType<T> {
  return schema;
}

/** Validate a merged configuration map against a Zod schema. */
export function validateConfig<T>(schema: z.ZodType<T>, config: unknown): T {
  const result = schema.safeParse(config);
  if (!result.success) {
    throw new ConfigValidationError(result.error.issues);
  }
  return result.data;
}

/**
 * Load configuration from `sources`, deep-merge (later wins), then validate
 * against `schema`. Returns typed config.
 */
export async function loadConfig<T>(
  schema: z.ZodType<T>,
  sources: readonly ConfigSource[],
  base: ConfigMap = {},
): Promise<T> {
  const merged = mergeConfig(
    base,
    ...(await Promise.all(sources.map((s) => Promise.resolve(s.load())))),
  );
  return validateConfig(schema, merged);
}
