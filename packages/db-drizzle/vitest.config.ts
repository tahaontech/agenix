import { defineFrameworkConfig } from "@agenix/vitest-config";

export default defineFrameworkConfig({ test: { env: { TESTCONTAINERS_RYUK_DISABLED: "true" } } });
