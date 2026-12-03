import { createApplication, defineApp, defineModule, type Application } from "@agenix/application";
import { createHonoHttpApplication } from "@agenix/backend-hono";
import { classProvider, token } from "@agenix/di";
import type { HttpApplication } from "@agenix/backend";

import {
  createUserContract,
  deleteUserContract,
  getUserContract,
  listUsersContract,
  updateUserContract,
  UserSchema,
  type CreateUser,
  type UpdateUser,
  type User,
} from "../shared/contracts.js";

/* ---------- UsersService (application-scoped DI; request scope per request) ---------- */

export class UsersService {
  private readonly users = new Map<string, User>();
  private seq = 0;

  constructor() {
    this.seed();
  }

  private seed(): void {
    const a = this.create({ name: "Ada Lovelace", email: "ada@example.com" });
    this.create({ name: "Grace Hopper", email: "grace@example.com" });
    void a;
  }

  list(): User[] {
    return [...this.users.values()];
  }
  get(id: string): User | undefined {
    return this.users.get(id);
  }
  create(input: CreateUser): User {
    const user: User = { id: `u${++this.seq}`, ...input };
    this.users.set(user.id, user);
    return user;
  }
  update(id: string, input: UpdateUser): User | undefined {
    const existing = this.users.get(id);
    if (existing === undefined) return undefined;
    const updated: User = { ...existing, ...input, id };
    this.users.set(id, updated);
    return updated;
  }
  remove(id: string): boolean {
    return this.users.delete(id);
  }
}

export const UsersServiceToken = token<UsersService>("usersService");

/* ---------- controller ---------- */

import { NotFoundError } from "@agenix/backend";

export class UsersController {
  constructor(private readonly users: UsersService) {}

  register(app: HttpApplication): void {
    app.registerRoute({ contract: listUsersContract, handler: () => this.users.list() });
    app.registerRoute({
      contract: getUserContract,
      handler: (ctx) => {
        const u = this.users.get(ctx.request.params.id);
        if (u === undefined) throw new NotFoundError("User not found");
        return u;
      },
    });
    app.registerRoute({
      contract: createUserContract,
      handler: (ctx) => this.users.create(ctx.request.body),
    });
    app.registerRoute({
      contract: updateUserContract,
      handler: (ctx) => {
        const u = this.users.update(ctx.request.params.id, ctx.request.body);
        if (u === undefined) throw new NotFoundError("User not found");
        return u;
      },
    });
    app.registerRoute({
      contract: deleteUserContract,
      handler: (ctx) => ({ ok: this.users.remove(ctx.request.params.id) }),
    });
  }
}

/* ---------- module ---------- */

export const usersModule = defineModule({
  name: "users",
  providers: [classProvider(UsersServiceToken, UsersService, { lifetime: "singleton" })],
  exports: [UsersServiceToken],
  controllers: [UsersController],
});

/* ---------- application + HTTP ---------- */

export async function createFullstackApplication(): Promise<{
  app: Application;
  http: HttpApplication;
}> {
  const app = createApplication(defineApp({ name: "fullstack-example", modules: [usersModule] }));
  await app.start();

  const http = createHonoHttpApplication(app, { title: "Full-stack Users API", version: "1.0.0" });

  // request-scoped DI demonstration + authentication integration point
  http.use(async (_ctx, next) => {
    await next();
  });
  http.useAuthentication(async (ctx, next) => {
    /* auth point; no-op in example */ await next();
    void ctx;
  });

  // UsersController: resolve per-app singleton service
  const controller = new UsersController(app.resolve(UsersServiceToken));
  controller.register(http);

  // OpenAPI output sanity
  void UserSchema;
  return { app, http };
}
