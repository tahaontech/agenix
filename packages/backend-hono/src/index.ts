import type { Application } from "@agenix/application";
import type {
  ControllerDefinition,
  ErrorHandler,
  HttpApplication,
  HttpRequest,
  HttpResponse,
  HttpServer,
  Middleware,
  OpenApiDocument,
  RouteDefinition,
} from "@agenix/backend";
import { ResponseValidationError, ValidationError, toOpenApiPath } from "@agenix/backend";
import { validateSchema, type Schema, z } from "@agenix/contracts";
import type { Container } from "@agenix/di";
import type { DiagnosticSink } from "@agenix/diagnostics";
import { type Context, Hono, type Next } from "hono";
import { serve } from "@hono/node-server";

const SCOPE_KEY = "framework.scope";

interface RegisteredRoute {
  readonly route: RouteDefinition;
}

/**
 * Hono-backed {@link HttpApplication}. Runtime-neutral `fetch`; Node serving
 * via `@hono/node-server`; on Bun use `fetch` with `Bun.serve`.
 */
export function createHonoHttpApplication(
  application: Application,
  options: {
    readonly diagnostics?: DiagnosticSink;
    readonly title?: string;
    readonly version?: string;
  } = {},
): HttpApplication {
  const hono = new Hono();
  const diagnostics = options.diagnostics ?? application.diagnostics;
  const routes: RegisteredRoute[] = [];
  const globalMiddleware: Middleware[] = [];
  let errorHandler: ErrorHandler = defaultErrorHandler;
  let globalValidation: {
    params?: Schema;
    query?: Schema;
    headers?: Schema;
    body?: Schema;
    response?: Schema;
  } = {};
  let server: { close(): void | Promise<void> } | undefined;

  // request-scoped DI + always dispose scope
  hono.use("*", async (c, next) => {
    const scope = application.container.createScope();
    c.set(SCOPE_KEY as never, scope as never);
    try {
      await next();
    } finally {
      await scope.dispose();
    }
  });

  const toHono =
    (mw: Middleware) =>
    async (c: Context, next: Next): Promise<void> => {
      const scope = scopeOf(c, application.container);
      await mw({ request: await buildRequest(c, scope) }, next);
    };

  const app: HttpApplication = {
    registerRoute(route) {
      registerRoute(route);
    },
    registerController(controller: ControllerDefinition) {
      const prefix = controller.prefix ?? "";
      for (const route of controller.routes) {
        const merged: RouteDefinition = {
          ...route,
          contract: { ...route.contract, path: joinPath(prefix, route.contract.path) },
        };
        registerRoute(merged, controller.middleware ?? []);
      }
    },
    use(middleware) {
      globalMiddleware.push(middleware);
      hono.use("*", toHono(middleware));
    },
    useAuthentication(middleware) {
      hono.use("*", toHono(middleware));
    },
    setErrorHandler(handler) {
      errorHandler = handler;
    },
    setGlobalValidation(validation) {
      globalValidation = { ...validation };
    },
    application,
    diagnostics,
    openApi: () =>
      generateOpenApi(options.title ?? application.name, options.version ?? "0.0.0", routes),
    async fetch(request: Request): Promise<Response> {
      return hono.fetch(request);
    },
    listen(port = 3000, hostname = "0.0.0.0"): Promise<HttpServer> {
      const srv = serve({ fetch: hono.fetch, port, hostname });
      server = srv as unknown as { close(): void | Promise<void> };
      return Promise.resolve({
        port,
        async close() {
          await server?.close();
          server = undefined;
        },
      });
    },
    async close() {
      await server?.close();
      server = undefined;
      const a = application as unknown as {
        stop?: () => Promise<void>;
        destroy?: () => Promise<void>;
      };
      await a.stop?.().catch(() => undefined);
      await a.destroy?.().catch(() => undefined);
    },
  };

  function registerRoute(
    route: RouteDefinition,
    extraMiddleware: readonly Middleware[] = [],
  ): void {
    const method = route.contract.method.toUpperCase();
    const path = route.contract.path;
    const routeMws = [...extraMiddleware, ...(route.middleware ?? [])];

    hono.on(method as never, path as never, async (c) => {
      await runRouteMiddleware(routeMws, c, application);
      try {
        const scope = scopeOf(c, application.container);
        const request = await validateRequest(
          route,
          await buildRequest(c, scope),
          globalValidation,
        );
        const result = await route.handler({ request } as never);
        const response = normalizeResponse(result);
        const responseSchema =
          route.validation?.response ?? globalValidation.response ?? route.contract.response;
        if (responseSchema !== undefined) {
          try {
            await validateSchema(responseSchema, response.body);
          } catch (issue) {
            throw new ResponseValidationError(
              issue instanceof Error ? [{ message: issue.message }] : [issue],
            );
          }
        }
        return jsonResponse(serializeBody(response.body), response.status, response.headers ?? {});
      } catch (error) {
        const r = await errorHandler(error, {
          request: await buildRequest(c, application.container),
        });
        return jsonResponse(serializeBody(r.body), r.status, r.headers ?? {});
      }
    });
    routes.push({ route });
  }

  hono.onError(async (err, _c) => {
    const r = await errorHandler(err, undefined);
    return jsonResponse(serializeBody(r.body), r.status, r.headers ?? {});
  });

  return app;
}

function scopeOf(c: Context, fallback: Container): Container {
  const scope = c.get(SCOPE_KEY as never) as Container | undefined;
  return scope ?? fallback;
}

function joinPath(prefix: string, path: string): string {
  const p = `${prefix}/${path}`.replace(/\/+/g, "/");
  return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
}

async function buildRequest(c: Context, scope: Container): Promise<HttpRequest> {
  let body: unknown = undefined;
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const text = await c.req.text().catch(() => "");
    if (text !== "") {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
  }
  return {
    method: c.req.method as HttpRequest["method"],
    path: c.req.path,
    params: c.req.param(),
    query: c.req.query(),
    headers: Object.fromEntries(c.req.raw.headers.entries()),
    body,
    scope,
    auth: { authenticated: false },
  };
}

async function validateRequest(
  route: RouteDefinition,
  request: HttpRequest,
  globalValidation: {
    params?: Schema;
    query?: Schema;
    headers?: Schema;
    body?: Schema;
    response?: Schema;
  } = {},
): Promise<HttpRequest> {
  const overrides = route.validation ?? {};
  const contract = route.contract.request ?? {};
  const paramsSchema = overrides.params ?? globalValidation.params ?? contract.params;
  const querySchema = overrides.query ?? globalValidation.query ?? contract.query;
  const headersSchema = overrides.headers ?? globalValidation.headers ?? contract.headers;
  const bodySchema = overrides.body ?? globalValidation.body ?? contract.body;
  try {
    const params = paramsSchema
      ? await validateSchema(paramsSchema, request.params)
      : request.params;
    const query = querySchema ? await validateSchema(querySchema, request.query) : request.query;
    const headers = headersSchema
      ? await validateSchema(headersSchema, request.headers)
      : request.headers;
    const body = bodySchema ? await validateSchema(bodySchema, request.body) : request.body;
    return { ...request, params, query, headers, body } as HttpRequest;
  } catch (error) {
    throw new ValidationError(error instanceof Error ? [{ message: error.message }] : [error]);
  }
}

function normalizeResponse(result: unknown): HttpResponse {
  if (typeof result === "object" && result !== null && "status" in result && "body" in result)
    return result as HttpResponse;
  return { status: 200, body: result };
}

function jsonResponse(body: string, status: number, headers: Record<string, string>): Response {
  return new Response(body, { status, headers });
}

function serializeBody(body: unknown): string {
  if (typeof body === "string") return body;
  return JSON.stringify(body ?? null);
}

const defaultErrorHandler: ErrorHandler = (error) => {
  if (typeof error === "object" && error !== null && "status" in error && "code" in error) {
    const e = error as { status: number; code: string; message: string; details?: unknown };
    return {
      status: e.status,
      body: {
        error: {
          code: e.code,
          message: e.message,
          ...(e.details !== undefined ? { details: e.details } : {}),
        },
      },
    };
  }
  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL_ERROR",
        message: error instanceof Error ? error.message : "Internal error",
      },
    },
  };
};

function generateOpenApi(
  title: string,
  version: string,
  routes: readonly RegisteredRoute[],
): OpenApiDocument {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const { route } of routes) {
    const path = toOpenApiPath(route.contract.path);
    const method = route.contract.method.toLowerCase();
    const parameters = paramsSchema(route);
    const bucket = paths[path] ?? {};
    paths[path] = bucket;
    bucket[method] = {
      ...(route.contract.id !== undefined ? { operationId: route.contract.id } : {}),
      ...(route.contract.summary !== undefined ? { summary: route.contract.summary } : {}),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(bodySchema(route) !== undefined
        ? {
            requestBody: {
              content: { "application/json": { schema: jsonSchema(bodySchema(route)) } },
            },
          }
        : {}),
      responses: {
        "200": {
          description: "OK",
          content: {
            "application/json": {
              schema: jsonSchema(route.validation?.response ?? route.contract.response),
            },
          },
        },
      },
    };
  }
  return { openapi: "3.1.0", info: { title, version }, paths };
}

function paramsSchema(route: RouteDefinition): unknown[] {
  const params = route.contract.request?.params;
  if (params === undefined) return [];
  const schema = jsonSchema(params);
  return Object.keys(schema.properties ?? {}).map((name) => ({
    name,
    in: "path",
    required: true,
    schema: {},
  }));
}

function bodySchema(route: RouteDefinition): Schema | undefined {
  return route.validation?.body ?? route.contract.request?.body;
}

function jsonSchema(schema: Schema | undefined): {
  properties?: Record<string, unknown>;
  type?: string;
} {
  if (schema === undefined) return {};
  try {
    return z.toJSONSchema(schema as z.ZodType) as {
      properties?: Record<string, unknown>;
      type?: string;
    };
  } catch {
    return {};
  }
}

async function runRouteMiddleware(
  routeMws: readonly ((ctx: never, next: () => Promise<void>) => Promise<void> | void)[],
  c: Context,
  application: Application,
): Promise<void> {
  let i = 0;
  const next = async (): Promise<void> => {
    const mw = routeMws[i];
    i += 1;
    if (mw !== undefined) {
      const scope = scopeOf(c, application.container);
      const request = await buildRequest(c, scope);
      await mw({ request } as never, next);
    }
  };
  await next();
}
