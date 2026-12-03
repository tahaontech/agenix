/** @agenix/deployment — Docker templates + production startup + health. */
export const DOCKER_TEMPLATES = [
  "single-process-monolith",
  "api-plus-worker",
  "sqlite-local",
  "postgresql-production",
  "redis-jobs",
] as const;

export interface DockerTemplate {
  readonly name: string;
  readonly files: readonly { path: string; content: string }[];
}

export function dockerTemplate(kind: (typeof DOCKER_TEMPLATES)[number]): DockerTemplate {
  const base = `# ${kind}\nFROM node:26-alpine\nWORKDIR /app\nCOPY . .\nRUN corepack enable && pnpm install --frozen-lockfile && pnpm build\nENV NODE_ENV=production\nHEALTHCHECK CMD wget -qO- http://localhost:3000/health || exit 1\n`;
  if (kind === "api-plus-worker")
    return {
      name: kind,
      files: [
        { path: "Dockerfile", content: base + `CMD ["node","dist/server.js"]` },
        { path: "Dockerfile.worker", content: base + `CMD ["node","dist/worker.js"]` },
        {
          path: "docker-compose.yml",
          content: `services:\n  api:\n    build: .\n  worker:\n    build: { context: ., dockerfile: Dockerfile.worker }\n  redis:\n    image: redis:7-alpine\n`,
        },
      ],
    };
  if (kind === "postgresql-production")
    return {
      name: kind,
      files: [
        { path: "Dockerfile", content: base + `CMD ["node","dist/server.js"]` },
        {
          path: "docker-compose.yml",
          content: `services:\n  app:\n    build: .\n    environment: [ DATABASE_URL=postgresql://user:pass@db/app ]\n  db:\n    image: postgres:16-alpine\n`,
        },
      ],
    };
  if (kind === "redis-jobs")
    return {
      name: kind,
      files: [
        {
          path: "docker-compose.yml",
          content: `services:\n  app:\n    build: .\n  worker:\n    build: .\n    command: node dist/worker.js\n  redis:\n    image: redis:7-alpine\n`,
        },
      ],
    };
  if (kind === "sqlite-local")
    return {
      name: kind,
      files: [
        {
          path: "Dockerfile",
          content: base + `VOLUME /app/data` + `\nCMD ["node","dist/server.js"]`,
        },
      ],
    };
  return {
    name: kind,
    files: [{ path: "Dockerfile", content: base + `CMD ["node","dist/server.js"]` }],
  };
}

export function productionStart(): string {
  return "node dist/server.js";
}
export function healthCheckPath(): string {
  return "/health";
}
