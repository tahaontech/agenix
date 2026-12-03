import { useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "@agenix/frontend-react";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Dialog from "@radix-ui/react-dialog";

import { createApiClient, type ApiError } from "@agenix/http-client";
import {
  createUserContract,
  CreateUserSchema,
  deleteUserContract,
  listUsersContract,
  type CreateUser,
  type User,
  updateUserContract,
} from "../../shared/contracts.js";

// type-safe frontend API consumption; only shared contracts, never backend impl
const api = createApiClient({ baseUrl: "" });

/* ---------- Users list (TanStack Query + Radix + Tailwind) ---------- */
export function UsersPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["users"], queryFn: () => api.request(listUsersContract) });
  const remove = useMutation({
    mutationFn: (id: string) => api.request(deleteUserContract, { params: { id } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["users"] }),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Users</h1>
      {query.isLoading && <p data-testid="loading">Loading…</p>}
      {query.isError && (
        <p className="text-red-600" data-testid="error">
          Error: {(query.error as Error).message}
        </p>
      )}
      <ul className="space-y-2" data-testid="user-list">
        {(query.data ?? []).map((user: User) => (
          <li
            key={user.id}
            className="flex items-center justify-between rounded border border-slate-200 p-2"
            data-testid="user-row"
          >
            <span>
              <span data-testid="user-name">{user.name}</span>{" "}
              <span className="text-slate-500">{user.email}</span>
            </span>
            <span className="flex gap-2">
              <a className="text-blue-600" href={`/users/${user.id}/edit`}>
                edit
              </a>
              <button className="text-red-600" onClick={() => remove.mutate(user.id)}>
                delete
              </button>
            </span>
          </li>
        ))}
      </ul>

      <Dialog.Root>
        <Dialog.Trigger
          className="rounded bg-blue-600 px-3 py-1 text-white"
          data-testid="open-help"
        >
          help
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/30" />
          <Dialog.Content
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-white p-4 shadow"
            data-testid="dialog"
          >
            <Dialog.Title className="font-bold">Users</Dialog.Title>
            <Dialog.Description>Manage users.</Dialog.Description>
            <Dialog.Close className="mt-2 rounded border px-2">close</Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

/* ---------- Create user (React Hook Form + Zod + runtime validation + error handling) ---------- */
export function CreateUserPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<CreateUser>({ resolver: zodResolver(CreateUserSchema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await api.request(createUserContract, { body: values });
      await qc.invalidateQueries({ queryKey: ["users"] });
      navigate({ to: "/" });
    } catch (e) {
      setError("root", { message: (e as ApiError).message ?? "Request failed" });
    }
  });

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-3" data-testid="create-form">
      <h1 className="text-2xl font-bold">New user</h1>
      <div>
        <label className="block text-sm">Name</label>
        <input
          {...register("name")}
          className="w-full rounded border border-slate-300 p-2"
          data-testid="name"
        />
        {errors.name && (
          <p className="text-red-600" data-testid="name-error">
            {errors.name.message}
          </p>
        )}
      </div>
      <div>
        <label className="block text-sm">Email</label>
        <input
          {...register("email")}
          className="w-full rounded border border-slate-300 p-2"
          data-testid="email"
        />
        {errors.email && (
          <p className="text-red-600" data-testid="email-error">
            {errors.email.message}
          </p>
        )}
      </div>
      {errors.root?.message && (
        <p className="text-red-600" data-testid="root-error">
          {errors.root.message}
        </p>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded bg-blue-600 px-3 py-1 text-white"
        data-testid="submit"
      >
        Create
      </button>
    </form>
  );
}

/* ---------- Edit user ---------- */
export function EditUserPage() {
  const navigate = useNavigate();
  const params = useParams({ from: "/users//edit" });
  const qc = useQueryClient();
  const user = useQuery({
    queryKey: ["users", params.id],
    queryFn: () =>
      api.request(listUsersContract).then((us: User[]) => us.find((u) => u.id === params.id)),
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateUser>({ resolver: zodResolver(CreateUserSchema) });

  const onSubmit = handleSubmit(async (values) => {
    await api.request(updateUserContract, { params: { id: params.id }, body: values });
    await qc.invalidateQueries({ queryKey: ["users"] });
    navigate({ to: "/" });
  });

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-3" data-testid="edit-form">
      <h1 className="text-2xl font-bold">Edit user</h1>
      <div>
        <label className="block text-sm">Name</label>
        <input
          {...register("name")}
          className="w-full rounded border border-slate-300 p-2"
          data-testid="name"
          defaultValue={user.data?.name ?? ""}
        />
        {errors.name && <p className="text-red-600">{errors.name.message}</p>}
      </div>
      <div>
        <label className="block text-sm">Email</label>
        <input
          {...register("email")}
          className="w-full rounded border border-slate-300 p-2"
          data-testid="email"
          defaultValue={user.data?.email ?? ""}
        />
        {errors.email && <p className="text-red-600">{errors.email.message}</p>}
      </div>
      <button
        type="submit"
        className="rounded bg-blue-600 px-3 py-1 text-white"
        data-testid="submit"
      >
        Save
      </button>
    </form>
  );
}
