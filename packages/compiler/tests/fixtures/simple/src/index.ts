import { defineModule } from "@agenix/application";
import { UsersService } from "./users.service.js";
export const usersModule = defineModule({ name: "users", providers: [] });
export { UsersService };
