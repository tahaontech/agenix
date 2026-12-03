/**
 * Runnable example: two modules with injected services.
 *
 *   pnpm --filter examples-two-modules start        # Node.js
 *   pnpm --filter examples-two-modules start:bun     # Bun
 *   node examples/two-modules/main.mjs
 *   bun  examples/two-modules/main.mjs
 *
 * Two modules:
 *   - `users`     provides + exports `UserService`
 *   - `notifications` imports `users`, injects `UserService`, exports `NotificationService`
 */
import { createApplication, defineApp, defineModule } from "@agenix/application";
import { classProvider, token } from "@agenix/di";

// Provider tokens (explicit).
const UserServiceToken = token("userService");
const NotificationServiceToken = token("notificationService");

// Services (constructor injection).
class UserService {
  findName(id) {
    return `user-${id}`;
  }
}

class NotificationService {
  constructor(userService) {
    this.userService = userService; // injected
  }

  welcome(id) {
    return `welcome, ${this.userService.findName(id)}`;
  }
}

// Module 1: `users`.
const usersModule = defineModule({
  name: "users",
  providers: [classProvider(UserServiceToken, UserService)],
  exports: [UserServiceToken],
});

// Module 2: `notifications`, imports `users`, injects `UserService`.
const notificationsModule = defineModule({
  name: "notifications",
  imports: [usersModule],
  providers: [
    classProvider(NotificationServiceToken, NotificationService, { inject: [UserServiceToken] }),
  ],
  exports: [NotificationServiceToken],
});

// Application.
const app = createApplication(
  defineApp({
    name: "two-modules-example",
    modules: [notificationsModule],
  }),
);

await app.start();

const notifications = app.resolve(NotificationServiceToken);
console.log(notifications.welcome(7)); // -> welcome, user-7

await app.shutdown();
