import type { HttpMethod, RequestOf, ResponseOf, RouteContract, Schema } from "@agenix/contracts";
import type { Container } from "@agenix/di";
import type { DiagnosticSink } from "@agenix/diagnostics";

/* ------------------------------------------------------------------ *
 * HTTP model
 * ------------------------------------------------------------------ */

/** Incoming HTTP request with validated parts + request-scoped DI. */
export interface HttpRequest<
  Params = Record<string, string>,
  Query = Record<string, string | undefined>,
  Headers = Record<string, string | undefined>,
  Body = unknown,
> {
  readonly method: HttpMethod;
  readonly path: string;
  readonly params: Params;
  readonly query: Query;
  readonly headers: Headers;
  readonly body: Body;
  /** Request-scoped DI container (child of the application scope). */
  readonly scope: Container;
  /** Populated by authentication middleware. */
  readonly auth: AuthenticationResult;
}

/** Outgoing HTTP response. */
export interface HttpResponse<Body = unknown> {
  readonly status: number;
  readonly headers?: Record<string, string>;
  readonly body: Body;
}

/** Authentication outcome. */
export interface AuthenticationResult {
  readonly authenticated: boolean;
  readonly principal?: unknown;
}

/** Route handler context. */
export interface HttpContext<
  Params = Record<string, string>,
  Query = Record<string, string | undefined>,
  Headers = Record<string, string | undefined>,
  Body = unknown,
> {
  readonly request: HttpRequest<Params, Query, Headers, Body>;
}

export type Next = () => Promise<void>;

/** Middleware. Runs before handler; call `next()`. */
export type Middleware = (ctx: HttpContext, next: Next) => Promise<void> | void;

/** Named authentication middleware integration point. */
export interface AuthenticationMiddleware extends Middleware {
  readonly kind: "authentication";
}

/** Context typed from a {@link RouteContract}. */
export type HttpContextFor<C extends RouteContract> = HttpContext<
  RequestOf<C>["params"],
  RequestOf<C>["query"],
  RequestOf<C>["headers"],
  RequestOf<C>["body"]
>;

/** Route handler returning a response (validated against `C['response']`). */
export type HttpHandler<C extends RouteContract = RouteContract> = (
  ctx: HttpContextFor<C>,
) =>
  | HttpResponse<ResponseOf<C>>
  | Promise<HttpResponse<ResponseOf<C>>>
  | ResponseOf<C>
  | Promise<ResponseOf<C>>;

/* ------------------------------------------------------------------ *
 * Routes & controllers
 * ------------------------------------------------------------------ */

/** A route bound to a contract + handler. */
export interface RouteDefinition<C extends RouteContract = RouteContract> {
  readonly contract: C;
  readonly handler: HttpHandler<C>;
  /** Route-level middleware (runs after global middleware, before handler). */
  readonly middleware?: readonly Middleware[];
  /** Route-level validation schema overrides. */
  readonly validation?: {
    readonly params?: Schema;
    readonly query?: Schema;
    readonly headers?: Schema;
    readonly body?: Schema;
    readonly response?: Schema;
  };
}

/** Define a route. */
export function defineRoute<C extends RouteContract>(
  route: RouteDefinition<C>,
): RouteDefinition<C> {
  return Object.freeze({ ...route });
}

/** A controller grouping routes under a name/prefix. */
export interface ControllerDefinition {
  readonly name: string;
  readonly prefix?: string;
  readonly routes: readonly RouteDefinition[];
  readonly middleware?: readonly Middleware[];
}

/** Define a controller. */
export function defineController(controller: ControllerDefinition): ControllerDefinition {
  return Object.freeze({ ...controller, routes: Object.freeze([...controller.routes]) });
}

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

/** Base HTTP error. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(
    status: number,
    message: string,
    options: { code?: string; details?: unknown; cause?: unknown } = {},
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "HttpError";
    this.status = status;
    this.code = options.code ?? "HTTP_ERROR";
    if (options.details !== undefined) this.details = options.details;
  }
}

export class NotFoundError extends HttpError {
  constructor(message = "Not found", details?: unknown) {
    super(404, message, { code: "NOT_FOUND", details });
    this.name = "NotFoundError";
  }
}
export class BadRequestError extends HttpError {
  constructor(message = "Bad request", details?: unknown) {
    super(400, message, { code: "BAD_REQUEST", details });
    this.name = "BadRequestError";
  }
}
export class UnauthorizedError extends HttpError {
  constructor(message = "Unauthorized", details?: unknown) {
    super(401, message, { code: "UNAUTHORIZED", details });
    this.name = "UnauthorizedError";
  }
}
export class ForbiddenError extends HttpError {
  constructor(message = "Forbidden", details?: unknown) {
    super(403, message, { code: "FORBIDDEN", details });
    this.name = "ForbiddenError";
  }
}
export class ConflictError extends HttpError {
  constructor(message = "Conflict", details?: unknown) {
    super(409, message, { code: "CONFLICT", details });
    this.name = "ConflictError";
  }
}

/** Request validation failure (400). */
export class ValidationError extends HttpError {
  readonly issues: readonly unknown[];
  constructor(issues: readonly unknown[], message = "Validation failed") {
    super(400, message, { code: "VALIDATION_ERROR", details: issues });
    this.name = "ValidationError";
    this.issues = [...issues];
  }
}

/** Response validation failure (500; invalid server response). */
export class ResponseValidationError extends HttpError {
  readonly issues: readonly unknown[];
  constructor(issues: readonly unknown[], message = "Invalid response") {
    super(500, message, { code: "RESPONSE_VALIDATION_ERROR", details: issues });
    this.name = "ResponseValidationError";
    this.issues = [...issues];
  }
}

/** Centralized error handler. */
export type ErrorHandler = (
  error: unknown,
  ctx: HttpContext | undefined,
) => HttpResponse | Promise<HttpResponse>;

/* ------------------------------------------------------------------ *
 * Application
 * ------------------------------------------------------------------ */

/** HTTP server lifecycle handle. */
export interface HttpServer {
  /** Port actually bound. */
  readonly port: number;
  /** Stop accepting connections + close; graceful. */
  close(): Promise<void>;
}

/** Runtime-neutral HTTP application interface. */
export interface HttpApplication {
  /** Register a route. */
  registerRoute(route: RouteDefinition): void;
  /** Register a controller. */
  registerController(controller: ControllerDefinition): void;
  /** Register global middleware (order = registration order). */
  use(middleware: Middleware): void;
  /** Register an authentication middleware integration point. */
  useAuthentication(middleware: AuthenticationMiddleware): void;
  /** Set centralized error handler. */
  setErrorHandler(handler: ErrorHandler): void;
  /** Set global validation applied to every request (merged with route validation). */
  setGlobalValidation(validation: {
    readonly params?: Schema;
    readonly query?: Schema;
    readonly headers?: Schema;
    readonly body?: Schema;
    readonly response?: Schema;
  }): void;
  /** Underlying runtime-neutral `@agenix/application`. */
  readonly application: { readonly name: string; readonly container: Container };
  /** Diagnostic sink. */
  readonly diagnostics: DiagnosticSink;
  /** Generate OpenAPI document. */
  openApi(): OpenApiDocument;
  /** Fetch-style handler (runtime-neutral; works on Node + Bun + workers). */
  fetch(request: Request): Promise<Response>;
  /** Start listening (implementation provided by adapter). */
  listen(port?: number, hostname?: string): Promise<HttpServer>;
  /** Graceful shutdown. */
  close(): Promise<void>;
}

/* ------------------------------------------------------------------ *
 * OpenAPI
 * ------------------------------------------------------------------ */

export interface OpenApiDocument {
  readonly openapi: string;
  readonly info: { readonly title: string; readonly version: string };
  readonly paths: Record<string, Record<string, unknown>>;
  readonly components?: { readonly schemas?: Record<string, unknown> };
}

/** Convert path `:param` to OpenAPI `{param}`. */
export function toOpenApiPath(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}
