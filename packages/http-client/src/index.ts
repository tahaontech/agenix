import {
  validateSchema,
  type ResponseOf,
  type RouteContract,
  type Schema,
} from "@agenix/contracts";

/** Thrown when the API responds with a non-2xx status or invalid body. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API error ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** Thrown when a response fails runtime schema validation. */
export class InvalidResponseError extends Error {
  readonly issues: readonly unknown[];
  constructor(issues: readonly unknown[]) {
    super("Invalid response from API");
    this.name = "InvalidResponseError";
    this.issues = [...issues];
  }
}

/** Options for {@link createApiClient}. */
export interface ApiClientOptions {
  readonly baseUrl: string;
  /** Override `fetch`. */
  readonly fetch?: typeof fetch;
  /** Default headers. */
  readonly headers?: Record<string, string>;
}

/** Per-request input (validated against the contract). */
export interface RequestInput {
  readonly params?: Record<string, string | number>;
  readonly query?: Record<string, string | number | boolean | undefined>;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
}

/** Typed API client. */
export interface ApiClient {
  request<C extends RouteContract>(contract: C, input?: RequestInput): Promise<ResponseOf<C>>;
}

/**
 * Create a typed API client bound to shared {@link RouteContract}s. The same
 * contracts used by the backend type + validate the client. Uses global `fetch`
 * (Node 26 + Bun). No backend implementation is imported.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const baseHeaders = options.headers ?? {};
  return {
    async request<C extends RouteContract>(
      contract: C,
      input: RequestInput = {},
    ): Promise<ResponseOf<C>> {
      const path = buildPath(contract.path, input.params ?? {});
      const query = buildQuery(input.query ?? {});
      const url = `${options.baseUrl.replace(/\/$/, "")}${path}${query}`;
      const hasBody =
        contract.method !== "GET" && contract.method !== "HEAD" && input.body !== undefined;
      const res = await fetchImpl(url, {
        method: contract.method,
        headers: {
          ...baseHeaders,
          ...(hasBody ? { "content-type": "application/json" } : {}),
          ...(input.headers ?? {}),
        },
        ...(hasBody ? { body: JSON.stringify(input.body) } : {}),
      });
      const text = await res.text();
      let parsed: unknown = undefined;
      if (text !== "") {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }
      if (!res.ok) throw new ApiError(res.status, parsed);
      const responseSchema = contract.response as Schema | undefined;
      if (responseSchema !== undefined) {
        try {
          return (await validateSchema(responseSchema, parsed)) as ResponseOf<C>;
        } catch (issue) {
          throw new InvalidResponseError(
            issue instanceof Error ? [{ message: issue.message }] : [issue],
          );
        }
      }
      return parsed as ResponseOf<C>;
    },
  };
}

function buildPath(template: string, params: Record<string, string | number>): string {
  return template.replace(/:([A-Za-z0-9_]+)/g, (_m, key: string) =>
    encodeURIComponent(String(params[key] ?? "")),
  );
}

function buildQuery(query: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(query).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return "";
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)]));
  return `?${qs.toString()}`;
}
