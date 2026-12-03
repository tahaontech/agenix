import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  defineContract,
  SchemaValidationError,
  validateSchema,
  type RequestOf,
  type ResponseOf,
} from "@agenix/contracts";

function expectType<T>(_value: T): void {
  // type-only assertion
}

describe("@agenix/contracts", () => {
  it("defines typed route contracts + infers request/response", async () => {
    const UserSchema = z.object({ id: z.string(), name: z.string() });
    const contract = defineContract({
      method: "POST",
      path: "/users",
      request: {
        body: z.object({ name: z.string() }),
        query: z.object({ verbose: z.coerce.boolean().optional() }),
        params: z.object({}),
        headers: z.object({}),
      },
      response: UserSchema,
    });
    expect(contract.method).toBe("POST");
    expect(Object.isFrozen(contract)).toBe(true);

    // compile-time inference (types)
    type Req = RequestOf<typeof contract>;
    expectType<Req>({} as Req);
    type Resp = ResponseOf<typeof contract>;
    expectType<Resp>({ id: "1", name: "x" });

    // runtime validation via Standard Schema
    const bodySchema = contract.request?.body;
    expect(bodySchema).toBeDefined();
    if (bodySchema !== undefined) {
      await expect(validateSchema(bodySchema, { name: "x" })).resolves.toEqual({ name: "x" });
    }
    await expect(validateSchema(UserSchema, { id: 1, name: 2 })).rejects.toThrow(
      SchemaValidationError,
    );
  });

  it("Zod 4 implements Standard Schema", () => {
    const s = z.object({ a: z.number() });
    expect(typeof s["~standard"].validate).toBe("function");
    expect(s["~standard"].version).toBe(1);
  });
});
