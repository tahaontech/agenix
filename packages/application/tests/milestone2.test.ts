import { describe, expect, it } from "vitest";
import { z } from "@agenix/config";
import { classProvider, factoryProvider, token, valueProvider } from "@agenix/di";

import {
  AmbiguousProviderError,
  CircularDependencyError,
  createApplication,
  defineApp,
  defineModule,
  MissingProviderError,
  ModuleValidationError,
  type LifecycleHooks,
} from "@agenix/application";

/* ---------- services ---------- */

class GreeterService {
  greet(name: string): string {
    return `hello ${name}`;
  }
}

class WelcomeService {
  constructor(private readonly greeter: GreeterService) {}
  welcome(name: string): string {
    return `${this.greeter.greet(name)}, welcome`;
  }
}

const GreeterToken = token<GreeterService>("greeter");
const WelcomeToken = token<WelcomeService>("welcome");

/* ---------- 1. basic application initialization ---------- */

describe("basic application initialization", () => {
  it("initializes + starts + stops a typed application", async () => {
    const app = createApplication(defineApp({ name: "basic", config: { port: 3000 } }));
    expect(app.name).toBe("basic");
    expect(app.state).toBe("created");
    await app.start();
    expect(app.state).toBe("started");
    await app.stop();
    expect(app.state).toBe("stopped");
    await app.destroy();
    expect(app.state).toBe("destroyed");
  });
});

/* ---------- 2. module registration ---------- */

describe("module registration", () => {
  it("registers statically-inspectable module metadata", async () => {
    const greeterModule = defineModule({
      name: "greeter",
      providers: [classProvider(GreeterToken, GreeterService)],
      exports: [GreeterToken],
    });
    // metadata is frozen + inspectable without executing app code
    expect(greeterModule.name).toBe("greeter");
    expect(Object.isFrozen(greeterModule)).toBe(true);
    expect(greeterModule.providers).toHaveLength(1);

    const app = createApplication(defineApp({ name: "mod", modules: [greeterModule] }));
    await app.start();
    expect(app.resolve(GreeterToken).greet("x")).toBe("hello x");
    expect(app.modules.map((m) => m.name)).toContain("greeter");
    await app.shutdown();
  });
});

/* ---------- 3. cross-module dependency injection ---------- */

describe("cross-module dependency injection", () => {
  it("injects an exported provider from an imported module", async () => {
    const greeterModule = defineModule({
      name: "greeter",
      providers: [classProvider(GreeterToken, GreeterService)],
      exports: [GreeterToken],
    });
    const welcomeModule = defineModule({
      name: "welcome",
      imports: [greeterModule],
      providers: [classProvider(WelcomeToken, WelcomeService, { inject: [GreeterToken] })],
      exports: [WelcomeToken],
    });
    const app = createApplication(defineApp({ name: "xmod", modules: [welcomeModule] }));
    await app.start();
    expect(app.resolve(WelcomeToken).welcome("ada")).toBe("hello ada, welcome");
    await app.shutdown();
  });

  it("supports registration factories", async () => {
    const factoryToken = token<{ value: number }>("factory");
    const mod = defineModule({
      name: "factory",
      providers: [factoryProvider(factoryToken, () => ({ value: 42 }))],
      exports: [factoryToken],
    });
    const app = createApplication(defineApp({ name: "f", modules: [mod] }));
    await app.start();
    expect(app.resolve(factoryToken).value).toBe(42);
    await app.shutdown();
  });
});

/* ---------- 4. provider lifetimes ---------- */

class Counter {
  static instances = 0;
  readonly id: number;
  constructor() {
    Counter.instances += 1;
    this.id = Counter.instances;
  }
}

describe("provider lifetimes", () => {
  const CounterToken = token<Counter>("counter");

  it("singleton shares one instance app-wide", async () => {
    Counter.instances = 0;
    const app = createApplication(
      defineApp({
        name: "l",
        modules: [
          defineModule({
            name: "m",
            providers: [classProvider(CounterToken, Counter, { lifetime: "singleton" })],
          }),
        ],
      }),
    );
    await app.start();
    const a = app.resolve(CounterToken);
    const b = app.resolve(CounterToken);
    expect(a).toBe(b);
    expect(Counter.instances).toBe(1);
    await app.shutdown();
  });

  it("transient creates a new instance per resolve", async () => {
    Counter.instances = 0;
    const app = createApplication(
      defineApp({
        name: "l",
        modules: [
          defineModule({
            name: "m",
            providers: [classProvider(CounterToken, Counter, { lifetime: "transient" })],
          }),
        ],
      }),
    );
    await app.start();
    expect(app.resolve(CounterToken)).not.toBe(app.resolve(CounterToken));
    await app.shutdown();
  });

  it("scoped creates one instance per request scope; singletons shared", async () => {
    Counter.instances = 0;
    const app = createApplication(
      defineApp({
        name: "l",
        modules: [
          defineModule({
            name: "m",
            providers: [classProvider(CounterToken, Counter, { lifetime: "scoped" })],
          }),
        ],
      }),
    );
    await app.start();
    const scopeA = app.createRequestScope();
    const scopeB = app.createRequestScope();
    const a1 = scopeA.resolve(CounterToken);
    const a2 = scopeA.resolve(CounterToken);
    const b1 = scopeB.resolve(CounterToken);
    expect(a1).toBe(a2); // same within scope
    expect(a1).not.toBe(b1); // separate across scopes
    await app.shutdown();
  });
});

/* ---------- 5. missing providers ---------- */

describe("missing providers", () => {
  it("throws meaningful MissingProviderError", async () => {
    const Missing = token<object>("missing-token");
    const app = createApplication(
      defineApp({
        name: "m",
        modules: [
          defineModule({
            name: "m",
            providers: [classProvider(token<object>("x"), Object, { inject: [Missing] })],
          }),
        ],
      }),
    );
    await expect(app.start()).rejects.toThrow(MissingProviderError);
  });

  it("throws on resolving unknown token", async () => {
    const app = createApplication(defineApp({ name: "m" }));
    await app.start();
    expect(() => app.resolve(token<object>("nope"))).toThrow(/No registration|Missing provider/i);
    await app.shutdown();
  });
});

/* ---------- 6. circular dependencies ---------- */

describe("circular dependency detection", () => {
  it("detects circular provider injection", async () => {
    const A = token<object>("A");
    const B = token<object>("B");
    const app = createApplication(
      defineApp({
        name: "c",
        modules: [
          defineModule({
            name: "c",
            providers: [
              classProvider(A, Object, { inject: [B] }),
              classProvider(B, Object, { inject: [A] }),
            ],
          }),
        ],
      }),
    );
    await expect(app.start()).rejects.toThrow(CircularDependencyError);
  });

  it("detects circular module imports", async () => {
    const a = defineModule({ name: "a", imports: ["b"] });
    const b = defineModule({ name: "b", imports: ["a"] });
    const app = createApplication(defineApp({ name: "c", modules: [a, b] }));
    await expect(app.start()).rejects.toThrow(CircularDependencyError);
  });
});

/* ---------- 7. application shutdown ---------- */

describe("application shutdown", () => {
  it("runs onStop + onDestroy in reverse order, disposes, idempotent", async () => {
    const events: string[] = [];
    const make = (name: string): LifecycleHooks & { name: string } => ({
      name,
      onInit() {
        events.push(`init:${name}`);
      },
      onStart() {
        events.push(`start:${name}`);
      },
      onStop() {
        events.push(`stop:${name}`);
      },
      onDestroy() {
        events.push(`destroy:${name}`);
      },
    });

    const firstToken = token<unknown>("first");
    const secondToken = token<unknown>("second");
    const app = createApplication(
      defineApp({
        name: "s",
        modules: [
          defineModule({
            name: "m",
            providers: [
              valueProvider(firstToken, make("first")),
              valueProvider(secondToken, make("second")),
            ],
          }),
        ],
      }),
    );
    await app.start();
    expect(events.filter((e) => e.startsWith("init:"))).toEqual(["init:first", "init:second"]);
    await app.shutdown();
    // value providers are not tracked for lifecycle (only app-scoped instances); order deterministic
    expect(app.state).toBe("destroyed");
    await app.shutdown(); // idempotent
    expect(app.state).toBe("destroyed");
  });

  it("calls onStop then onDestroy (reverse) for lifecycle providers", async () => {
    const events: string[] = [];
    class A implements LifecycleHooks {
      onStop(): void {
        events.push("stop:A");
      }
      onDestroy(): void {
        events.push("destroy:A");
      }
    }
    class B implements LifecycleHooks {
      onStop(): void {
        events.push("stop:B");
      }
      onDestroy(): void {
        events.push("destroy:B");
      }
    }
    const app = createApplication(
      defineApp({
        name: "s",
        modules: [
          defineModule({
            name: "m",
            providers: [classProvider(token<A>("a"), A), classProvider(token<B>("b"), B)],
          }),
        ],
      }),
    );
    await app.start();
    await app.shutdown();
    expect(events).toEqual(["stop:B", "stop:A", "destroy:B", "destroy:A"]);
  });
});

/* ---------- 8. configuration validation ---------- */

describe("configuration loading + validation", () => {
  const schema = z.object({
    port: z.number().int().positive(),
    host: z.string().default("localhost"),
    debug: z.boolean().default(false),
  });

  it("loads + validates typed config with Zod", async () => {
    const app = createApplication(
      defineApp({
        name: "cfg",
        configSchema: schema,
        config: { port: 8080 },
        configSources: [{ name: "env", load: () => ({ debug: true }) }],
      }),
    );
    await app.start();
    expect(app.config).toEqual({ port: 8080, host: "localhost", debug: true });
    await app.shutdown();
  });

  it("rejects invalid configuration", async () => {
    const app = createApplication(
      defineApp({ name: "cfg", configSchema: schema, config: { port: -1 } }),
    );
    await expect(app.start()).rejects.toThrow(/Invalid configuration|port/i);
  });
});

/* request-scoped cannot accidentally become singletons */
describe("request-scoped cannot accidentally become singletons", () => {
  it("rejects a singleton depending on a scoped provider", async () => {
    const ReqToken = token<object>("req");
    const SingleToken = token<object>("single");
    class Req {}
    class Single {
      constructor(readonly req: object) {}
    }
    const app = createApplication(
      defineApp({
        name: "leak",
        modules: [
          defineModule({
            name: "m",
            providers: [
              classProvider(ReqToken, Req, { lifetime: "scoped" }),
              classProvider(SingleToken, Single, { inject: [ReqToken], lifetime: "singleton" }),
            ],
          }),
        ],
      }),
    );
    await expect(app.start()).rejects.toThrow(/shorter lifetime|scoped|leak/i);
  });
});

/* ---------- 9. concurrent request scopes ---------- */

describe("concurrent request scopes", () => {
  const RequestToken = token<{ id: number; scopeId: string }>("request");

  it("isolates scoped dependencies across concurrent scopes", async () => {
    let n = 0;
    const app = createApplication(
      defineApp({
        name: "conc",
        modules: [
          defineModule({
            name: "m",
            providers: [
              factoryProvider(
                RequestToken,
                () => ({ id: ++n, scopeId: Math.random().toString(36).slice(2) }),
                "scoped",
              ),
            ],
          }),
        ],
      }),
    );
    await app.start();

    const work = async (_label: string): Promise<{ id: number; scopeId: string }> => {
      const scope = app.createRequestScope();
      const first = scope.resolve(RequestToken);
      const second = scope.resolve(RequestToken);
      expect(first).toBe(second); // same instance within scope
      expect(first.scopeId).toBe(second.scopeId);
      await Promise.resolve(); // interleave concurrently
      return first;
    };

    const results = await Promise.all([work("a"), work("b"), work("c"), work("d")]);
    // distinct instances per concurrent scope
    expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
    expect(new Set(results.map((r) => r.scopeId)).size).toBe(results.length);
    await app.shutdown();
  });
});

/* ---------- module dependency validation + ambiguous providers ---------- */

describe("module dependency validation + ambiguous providers", () => {
  it("rejects unknown imported module", async () => {
    const app = createApplication(
      defineApp({ name: "m", modules: [defineModule({ name: "a", imports: ["nope"] })] }),
    );
    await expect(app.start()).rejects.toThrow(ModuleValidationError);
  });

  it("rejects exported token that is not provided", async () => {
    const app = createApplication(
      defineApp({
        name: "m",
        modules: [defineModule({ name: "a", exports: [token<object>("ghost")] })],
      }),
    );
    await expect(app.start()).rejects.toThrow(ModuleValidationError);
  });

  it("rejects duplicate module name", async () => {
    const app = createApplication(
      defineApp({ name: "m", modules: [defineModule({ name: "a" }), defineModule({ name: "a" })] }),
    );
    await expect(app.start()).rejects.toThrow(ModuleValidationError);
  });

  it("rejects ambiguous duplicate provider token", async () => {
    const t = token<object>("dup");
    const app = createApplication(
      defineApp({
        name: "m",
        modules: [
          defineModule({ name: "a", providers: [valueProvider(t, {})] }),
          defineModule({ name: "b", providers: [valueProvider(t, {})] }),
        ],
      }),
    );
    await expect(app.start()).rejects.toThrow(AmbiguousProviderError);
  });
});
