import { z } from "@agenix/contracts";

export { z };

/** A user. */
export const UserSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  email: z.string().email(),
});
export type User = z.infer<typeof UserSchema>;

/** Create-user input. */
export const CreateUserSchema = z.object({
  name: z.string().min(1, "name is required"),
  email: z.string().email("invalid email"),
});
export type CreateUser = z.infer<typeof CreateUserSchema>;

/** Update-user input (partial). */
export const UpdateUserSchema = CreateUserSchema.partial();
export type UpdateUser = z.infer<typeof UpdateUserSchema>;

export const IdParamsSchema = z.object({ id: z.string().min(1) });

/* ---------- shared route contracts (safe to share server + client) ---------- */

export const listUsersContract = {
  method: "GET",
  path: "/api/users",
  response: z.array(UserSchema),
  id: "listUsers",
  summary: "List users",
} as const;

export const getUserContract = {
  method: "GET",
  path: "/api/users/:id",
  request: { params: IdParamsSchema },
  response: UserSchema,
  id: "getUser",
} as const;

export const createUserContract = {
  method: "POST",
  path: "/api/users",
  request: { body: CreateUserSchema },
  response: UserSchema,
  id: "createUser",
} as const;

export const updateUserContract = {
  method: "PATCH",
  path: "/api/users/:id",
  request: { params: IdParamsSchema, body: UpdateUserSchema },
  response: UserSchema,
  id: "updateUser",
} as const;

export const deleteUserContract = {
  method: "DELETE",
  path: "/api/users/:id",
  request: { params: IdParamsSchema },
  response: z.object({ ok: z.boolean() }),
  id: "deleteUser",
} as const;
