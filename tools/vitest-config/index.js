import { defineConfig, mergeConfig } from "vitest/config";

/**
 * Shared Vitest configuration for framework packages.
 *
 * @param {import("vitest/config").UserConfig} overrides
 * @returns {import("vitest/config").UserConfig}
 */
export function defineFrameworkConfig(overrides = {}) {
  /** @type {import("vitest/config").UserConfig} */
  const base = {
    test: {
      environment: "node",
      include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
      passWithNoTests: true,
      restoreMocks: true,
      clearMocks: true,
      mockReset: true,
      coverage: {
        provider: "v8",
        reporter: ["text", "lcov"],
        include: ["src/**/*.ts"],
        exclude: ["**/*.test.ts", "**/index.ts"],
      },
    },
  };
  return defineConfig(mergeConfig(base, overrides));
}

export default defineFrameworkConfig;
