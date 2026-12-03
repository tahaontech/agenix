import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { backendDevProxy } from "@agenix/frontend-vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // env separation: only VITE_* / PUBLIC_* reach the browser bundle
  envPrefix: ["VITE_", "PUBLIC_"],
  // development proxy between frontend and backend
  server: { proxy: backendDevProxy(process.env.BACKEND_URL ?? "http://localhost:3000", "/api") },
  preview: { proxy: backendDevProxy(process.env.BACKEND_URL ?? "http://localhost:3000", "/api") },
  build: { outDir: "dist", emptyOutDir: true },
});
