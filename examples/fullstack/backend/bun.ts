import { createFullstackApplication } from "./app.js";

// Bun execution (Bun 1.4): runtime-neutral `fetch` + `Bun.serve`.
const { http } = await createFullstackApplication();
const port = Number(Bun.env.PORT ?? 3000);
const server = Bun.serve({ port, fetch: http.fetch });
console.log(`backend listening on :${port}`);

// graceful shutdown
const shutdown = async (): Promise<void> => {
  await http.close();
  server.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
