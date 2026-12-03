import { describe, expect, it } from "vitest";
import { z } from "@agenix/contracts";

import { ApiError, createApiClient, InvalidResponseError } from "@agenix/http-client";

const User = z.object({ id: z.string(), name: z.string() });
const contract = {
  method: "GET" as const,
  path: "/users/:id",
  request: { params: z.object({ id: z.string() }) },
  response: User,
};

function mockFetch(response: { status?: number; body: unknown }) {
  return ((_url: string, _init?: unknown) =>
    Promise.resolve(
      new Response(JSON.stringify(response.body), { status: response.status ?? 200 }),
    )) as unknown as typeof fetch;
}

describe("@agenix/http-client", () => {
  it("requests + validates typed responses", async () => {
    const client = createApiClient({
      baseUrl: "http://x",
      fetch: mockFetch({ body: { id: "1", name: "a" } }),
    });
    const user = await client.request(contract, { params: { id: "1" } });
    expect(user).toEqual({ id: "1", name: "a" });
  });

  it("throws ApiError on non-2xx", async () => {
    const client = createApiClient({
      baseUrl: "http://x",
      fetch: mockFetch({ status: 404, body: { error: { message: "no" } } }),
    });
    await expect(client.request(contract, { params: { id: "1" } })).rejects.toThrow(ApiError);
  });

  it("throws InvalidResponseError on invalid response", async () => {
    const client = createApiClient({ baseUrl: "http://x", fetch: mockFetch({ body: { id: 1 } }) });
    await expect(client.request(contract, { params: { id: "1" } })).rejects.toThrow(
      InvalidResponseError,
    );
  });
});
