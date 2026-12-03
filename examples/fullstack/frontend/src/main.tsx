import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  RouterProvider,
  createRouter,
  createRootRoute,
  createRoute,
  Link,
  Outlet,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@agenix/frontend-tanstack";
import { createQueryClient } from "@agenix/frontend-tanstack";

import { UsersPage, CreateUserPage, EditUserPage } from "./pages.js";
import "./styles.css";

const queryClient = createQueryClient();

const rootRoute = createRootRoute({
  component: () => (
    <div className="min-h-screen bg-white text-slate-900">
      <nav className="flex gap-4 border-b border-slate-200 p-4">
        <Link
          to="/"
          className="text-blue-600 hover:underline"
          activeProps={{ className: "font-bold" }}
        >
          Users
        </Link>
        <Link to="/users/new" className="text-blue-600 hover:underline">
          New user
        </Link>
      </nav>
      <main className="p-4">
        <Outlet />
      </main>
    </div>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: UsersPage,
});
const createRoute2 = createRoute({
  getParentRoute: () => rootRoute,
  path: "/users/new",
  component: CreateUserPage,
});
const editRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/users/$id/edit",
  component: EditUserPage,
});

const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, createRoute2, editRoute]),
});

const rootEl = document.getElementById("root");
if (rootEl === null) throw new Error("root element missing");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
