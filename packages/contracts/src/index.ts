import { z } from "zod";

/** Re-export Zod. */
export { z };

/**
 * Standard Schema V1 (https://standardschema.dev). Zod 4 implements it.
 * Re-exported for `@standard-schema/spec` compatibility.
 */
export type { StandardSchemaV1 } from "@standard-schema/spec";

import type { StandardSchemaV1 } from "@standard-schema/spec";

/** Any schema implementing Standard Schema (Zod 4 included). */
export type Schema<TInput = unknown, TOutput = TInput> = StandardSchemaV1<TInput, TOutput>;

/** A Zod schema usable as a Standard Schema. */
export type ZodSchema<T = unknown> = z.ZodType<T>;

/** Infer a schema's input type. */
export type InferInput<S> = S extends StandardSchemaV1<infer I, unknown> ? I : never;

/** Infer a schema's output type. */
export type InferOutput<S> = S extends StandardSchemaV1<unknown, infer O> ? O : never;

/* ------------------------------------------------------------------ *
 * Route contracts
 * ------------------------------------------------------------------ */

/** HTTP methods. */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" | "HEAD";

/** Partial schemas for a request. */
export interface RequestSchemas {
  readonly params?: Schema;
  readonly query?: Schema;
  readonly headers?: Schema;
  readonly body?: Schema;
}

/** A fully-typed route contract shared by backend + frontend. */
export interface RouteContract<
  M extends HttpMethod = HttpMethod,
  Path extends string = string,
  Req extends RequestSchemas = RequestSchemas,
  Res = unknown,
  Err = unknown,
> {
  readonly method: M;
  readonly path: Path;
  readonly request?: Req;
  readonly response?: Schema<unknown, Res>;
  readonly errors?: Schema<unknown, Err>;
  /** Optional operation id (OpenAPI). */
  readonly id?: string;
  /** Optional summary (OpenAPI). */
  readonly summary?: string;
}

/** Define a typed route contract. */
export function defineContract<
  M extends HttpMethod,
  Path extends string,
  Req extends RequestSchemas,
  Res,
  Err = unknown,
>(contract: RouteContract<M, Path, Req, Res, Err>): RouteContract<M, Path, Req, Res, Err> {
  return Object.freeze({ ...contract });
}

type RequestPart<C extends RouteContract> = C extends { request: infer R }
  ? R
  : Record<string, never>;

/** Validated request parts inferred from a {@link RouteContract}. */
export interface RequestOf<C extends RouteContract> {
  params: RequestPart<C> extends { params: infer S } ? InferOutput<S> : Record<string, string>;
  query: RequestPart<C> extends { query: infer S }
    ? InferOutput<S>
    : Record<string, string | undefined>;
  headers: RequestPart<C> extends { headers: infer S }
    ? InferOutput<S>
    : Record<string, string | undefined>;
  body: RequestPart<C> extends { body: infer S } ? InferOutput<S> : undefined;
}

/** Response type inferred from a {@link RouteContract}. */
export type ResponseOf<C extends RouteContract> = C extends { response: infer S }
  ? InferOutput<S>
  : unknown;

/** Runtime-validate any Standard Schema. */
export async function validateSchema<S extends Schema>(
  schema: S,
  value: unknown,
): Promise<InferOutput<S>> {
  const result = await schema["~standard"].validate(value);
  if (result.issues !== undefined) {
    throw new SchemaValidationError(result.issues);
  }
  return result.value as InferOutput<S>;
}

/** Standard-Schema validation failure. */
export class SchemaValidationError extends Error {
  readonly issues: readonly unknown[];
  constructor(issues: readonly unknown[]) {
    super(`Schema validation failed: ${issues.map((i) => formatIssue(i)).join("; ")}`);
    this.name = "SchemaValidationError";
    this.issues = [...issues];
  }
}

function formatIssue(issue: unknown): string {
  if (typeof issue === "object" && issue !== null && "message" in issue) {
    return String(issue.message);
  }
  return String(issue);
}
