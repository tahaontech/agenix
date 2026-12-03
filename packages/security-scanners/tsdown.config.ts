import { defineConfig } from "tsdown";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  fixedExtension: false,
  sourcemap: true,
  clean: true,
  target: "es2024",
  external: ["axe-core", "@agenix/security", "@agenix/security-policy"],
  tsconfig: "tsconfig.json",
});
