import { describe, it, expect } from "vitest";
import { DEFAULT_JOB_POLICY, NoopQueue, moveToDeadLetter } from "../src/index.js";

describe("@agenix/queue", () => {
  it("worker retry policy + dead-letter", () => {
    expect(DEFAULT_JOB_POLICY.retry?.attempts).toBe(3);
    expect(DEFAULT_JOB_POLICY.retry?.backoff?.type).toBe("exponential");
    expect(DEFAULT_JOB_POLICY.deadLetter?.enabled).toBe(true);
  });
  it("NoopQueue local without Redis", async () => {
    const q = new NoopQueue();
    expect(await q.add()).toEqual({ id: "noop" });
    await q.close();
  });
  it("moveToDeadLetter", async () => {
    const dlq = {
      added: [] as unknown[],
      add(_n: string, d: unknown) {
        this.added.push(d);
        return Promise.resolve();
      },
    };
    await moveToDeadLetter({ name: "x", data: {}, failedReason: "err" } as never, dlq as never);
    expect(dlq.added.length).toBe(1);
  });
});
