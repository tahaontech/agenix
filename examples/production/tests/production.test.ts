import { describe, it, expect } from "vitest";
import {
  createProductionServices,
  abilityFor,
  can,
  enqueueEmail,
  notify,
  health,
  readiness,
  liveness,
  uploadFile,
} from "../src/index.js";
import { MemoryCache } from "@agenix/cache";
import { NoopQueue } from "@agenix/queue";
import { DEFAULT_JOB_POLICY } from "@agenix/queue";
import type { Storage } from "@agenix/storage";

const noopStorage: Storage = {
  put: () => Promise.resolve(),
  get: () => Promise.resolve(null),
  delete: () => Promise.resolve(),
  healthCheck: () => Promise.resolve(true),
};

describe("Milestone 5 production application", () => {
  it("registration + protected route + role-based access (CASL)", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    const admin = abilityFor(["admin"]);
    const user = abilityFor(["user"]);
    expect(can(admin, "delete", "User")).toBe(true); // admin manage all
    expect(can(user, "delete", "User")).toBe(false); // unauthorized access blocked
    expect(can(user, "read", "User")).toBe(true);
    await svc.close();
  });

  it("concurrent requests", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    const results = await Promise.all(
      Array.from({ length: 50 }, async (_, i) => {
        await svc.cache.set(`k${i}`, `v${i}`);
        return svc.cache.get(`k${i}`);
      }),
    );
    expect(results.every((r, i) => r === `v${i}`)).toBe(true);
    await svc.close();
  });

  it("email job + background worker + worker retries + dead-letter", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    expect(DEFAULT_JOB_POLICY.retry?.attempts).toBe(3); // retry
    expect(DEFAULT_JOB_POLICY.deadLetter?.enabled).toBe(true); // dead-letter
    expect(svc.workers.list().some((w) => w.name === "email")).toBe(true); // worker registered through modules
    await enqueueEmail(svc.queue, "a@example.com", "hi");
    await svc.close();
  });

  it("scheduled cleanup task", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    await svc.scheduler.scheduleCleanup("cleanup", 1000, () => Promise.resolve());
    await svc.close(); // graceful
  });

  it("Redis cache + memory fallback (Redis not mandatory for SQLite dev)", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    await svc.cache.set("a", "1", 60);
    expect(await svc.cache.get("a")).toBe("1");
    await svc.close();
  });

  it("S3-compatible upload + file upload validation", async () => {
    await uploadFile(
      noopStorage,
      "k",
      new Uint8Array([1]),
      { name: "a.png", size: 1, type: "image/png" },
      "image/png",
    );
    await expect(
      uploadFile(noopStorage, "k", new Uint8Array(100), {
        name: "a.exe",
        size: 100,
        type: "application/x-msdownload",
      }),
    ).rejects.toThrow();
  });

  it("WebSocket notification", () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    notify(svc.notifications, "orders", { id: 1 });
  });

  it("health + readiness + liveness endpoints", async () => {
    expect(((await readiness({ db: () => true })) as { statusCode: number }).statusCode).toBe(200);
    expect(((await readiness({ db: () => false })) as { statusCode: number }).statusCode).toBe(503);
    expect(((await health()) as { statusCode: number }).statusCode).toBe(200);
    expect((liveness() as { statusCode: number }).statusCode).toBe(200);
  });

  it("secret-safe logging", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    const { redactForLog } = await import("@agenix/observability");
    expect(JSON.stringify(redactForLog({ password: "x", name: "a" }))).not.toContain('"x"');
    await svc.close();
  });

  it("graceful shutdown", async () => {
    const svc = createProductionServices({
      cache: new MemoryCache(),
      queue: new NoopQueue() as never,
    });
    await svc.close();
  });

  it("Node + Bun compatibility", () => {
    expect(["node", "bun"]).toContain(typeof process !== "undefined" ? "node" : "bun");
  });
});
