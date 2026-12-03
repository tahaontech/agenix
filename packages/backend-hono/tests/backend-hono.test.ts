import { describe, expect, it } from "vitest";
import { z } from "@agenix/contracts";
import { createApplication, defineApp } from "@agenix/application";
import { token } from "@agenix/di";

import { createHonoHttpApplication } from "@agenix/backend-hono";

const User = z.object({ id: z.string(), name: z.string() });

async function makeApp() {
  const app = createApplication(defineApp({ name: "test" }));
  await app.start();
  return app;
}

describe("@agenix/backend-hono HTTP", () => {
  it("route + typed params + validation + response validation", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    http.registerRoute({
      contract: {
        method: "GET",
        path: "/users/:id",
        request: { params: z.object({ id: z.string() }) },
        response: User,
      },
      handler: (ctx) => ({ id: ctx.request.params["id"], name: "n" }),
    });

    const ok = await http.fetch(new Request("http://x/users/1"));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ id: "1", name: "n" });

    // invalid request: params schema fails -> 400 ValidationError
    const http2 = createHonoHttpApplication(app);
    http2.registerRoute({
      contract: {
        method: "GET",
        path: "/users/:id",
        request: { params: z.object({ id: z.string().regex(/^\d+$/) }) },
        response: User,
      },
      handler: (ctx) => ({ id: ctx.request.params["id"], name: "n" }),
    });
    const bad = await http2.fetch(new Request("http://x/users/abc"));
    expect(bad.status).toBe(400);
    const body = (await bad.json()) as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("invalid response -> 500 RESPONSE_VALIDATION_ERROR", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    http.registerRoute({
      contract: { method: "GET", path: "/x", response: User },
      handler: () => ({ id: 1, name: 2 }),
    });
    const res = await http.fetch(new Request("http://x/x"));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("RESPONSE_VALIDATION_ERROR");
  });

  it("centralized error handling", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    http.registerRoute({
      contract: { method: "GET", path: "/err" },
      handler: () => {
        throw new Error("boom");
      },
    });
    http.setErrorHandler(() => ({
      status: 500,
      body: { error: { code: "CUSTOM", message: "handled" } },
    }));
    const res = await http.fetch(new Request("http://x/err"));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("CUSTOM");
  });

  it("middleware registration + ordering", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    const order: string[] = [];
    http.use(async (_c, next) => {
      order.push("global-1");
      await next();
    });
    http.use(async (_c, next) => {
      order.push("global-2");
      await next();
    });
    http.registerRoute({
      contract: { method: "GET", path: "/m" },
      middleware: [
        async (_c, next) => {
          order.push("route");
          await next();
        },
      ],
      handler: () => {
        order.push("handler");
        return {};
      },
    });
    await http.fetch(new Request("http://x/m"));
    expect(order).toEqual(["global-1", "global-2", "route", "handler"]);
  });

  it("request-scoped DI", async () => {
    const app = await makeApp();
    const ScopeToken = token<{ scopeId: number }>("scopeTest");
    app.container.registerProvider({
      kind: "factory",
      token: ScopeToken,
      useFactory: () => ({ scopeId: Math.random() }),
      lifetime: "scoped",
    });
    const http = createHonoHttpApplication(app);
    http.registerRoute({
      contract: { method: "GET", path: "/scope" },
      handler: (ctx) => ({
        a: ctx.request.scope.resolve(ScopeToken),
        b: ctx.request.scope.resolve(ScopeToken),
      }),
    });
    const res = await http.fetch(new Request("http://x/scope"));
    const json = (await res.json()) as { a: unknown; b: unknown };
    expect(json.a).toEqual(json.b); // same instance within request scope
  });

  it("authentication middleware integration point", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    const order: string[] = [];
    http.useAuthentication(
      Object.assign(
        async (_c: unknown, next: () => Promise<void>) => {
          order.push("auth");
          await next();
        },
        { kind: "authentication" as const },
      ),
    );
    http.registerRoute({
      contract: { method: "GET", path: "/a" },
      handler: () => {
        order.push("handler");
        return {};
      },
    });
    await http.fetch(new Request("http://x/a"));
    expect(order).toEqual(["auth", "handler"]);
  });

  it("OpenAPI document generation", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app, { title: "API", version: "1.0.0" });
    http.registerRoute({
      contract: {
        method: "POST",
        path: "/users/:id",
        request: { params: z.object({ id: z.string() }), body: z.object({ name: z.string() }) },
        response: User,
        id: "createUser",
        summary: "create",
      },
      handler: () => ({ id: "1", name: "n" }),
    });
    const doc = http.openApi();
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toBe("API");
    expect(doc.paths["/users/{id}"]?.["post"]).toBeDefined();
  });

  it("graceful shutdown + close", async () => {
    const app = await makeApp();
    const http = createHonoHttpApplication(app);
    await http.close();
    expect(app.state).toBe("destroyed");
  });
});
