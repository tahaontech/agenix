import { defineFrameworkConfig } from "@agenix/vitest-config";
export default defineFrameworkConfig({ test: { testTimeout: 30000, hookTimeout: 30000 } });
