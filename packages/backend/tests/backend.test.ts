import { describe, expect, it } from "vitest";
import { z } from "@agenix/contracts";

import {
  BadRequestError,
  defineController,
  defineRoute,
  HttpError,
  NotFoundError,
  toOpenApiPath,
  ValidationError,
} from "@agenix/backend";

describe("@agenix/backend", () => {
  it("defines typed routes + controllers", () => {
    const route = defineRoute({
      contract: {
        method: "GET",
        path: "/users/:id",
        request: { params: z.object({ id: z.string() }) },
        response: z.object({ id: z.string() }),
      },
      handler: (ctx) => ({ id: ctx.request.params.id }),
    });
    expect(route.contract.method).toBe("GET");
    const controller = defineController({ name: "users", prefix: "/users", routes: [route] });
    expect(controller.routes).toHaveLength(1);
    expect(Object.isFrozen(controller)).toBe(true);
  });

  it("centralized HTTP errors", () => {
    expect(new NotFoundError().status).toBe(404);
    expect(new BadRequestError().status).toBe(400);
    expect(new ValidationError([{ message: "x" }]).status).toBe(400);
    const e = new HttpError(418, "teapot", { code: "TEAPOT" });
    expect(e.code).toBe("TEAPOT");
  });

  it("OpenAPI path conversion", () => {
    expect(toOpenApiPath("/users/:id/posts/:postId")).toBe("/users/{id}/posts/{postId}");
  });
});
