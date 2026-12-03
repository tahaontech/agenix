import { createFullstackApplication } from "./app.js";

// Node.js execution (Node.js 26 LTS).
const { http } = await createFullstackApplication();
const server = await http.listen(Number(process.env.PORT ?? 3000));
console.log(`backend listening on :${server.port}`);

// graceful shutdown
const shutdown = async (): Promise<void> => {
  await http.close();
  await server.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
