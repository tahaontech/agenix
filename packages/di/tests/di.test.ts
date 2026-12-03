import { describe, expect, it } from "vitest";

import { Container, token } from "@agenix/di";

class Service {
  readonly kind = "service";
}

describe("Container", () => {
  it("resolves registered values", () => {
    const container = new Container();
    const key = token<string>("greeting");
    container.registerValue(key, "hello");
    expect(container.resolve(key)).toBe("hello");
    expect(container.has(key)).toBe(true);
  });

  it("singleton lifetime caches one instance; transient creates new ones", () => {
    const container = new Container();
    const single = token<object>("single");
    const multi = token<object>("multi");
    container.register(single, () => ({}), "singleton");
    container.register(multi, () => ({}), "transient");
    expect(container.resolve(single)).toBe(container.resolve(single));
    expect(container.resolve(multi)).not.toBe(container.resolve(multi));
  });

  it("supports class constructor tokens", () => {
    const container = new Container();
    container.register(Service, () => new Service());
    expect(container.resolve(Service)).toBeInstanceOf(Service);
  });

  it("throws for unregistered tokens", () => {
    const container = new Container();
    expect(() => container.resolve(token<string>("nope"))).toThrow(/No registration/);
  });
});
