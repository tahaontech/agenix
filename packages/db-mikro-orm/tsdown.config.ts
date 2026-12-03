import { defineConfig } from "tsdown";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  fixedExtension: false,
  sourcemap: true,
  clean: true,
  target: "es2024",
  external: [
    "@mikro-orm/core",
    "@mikro-orm/sqlite",
    "@mikro-orm/postgresql",
    "@mikro-orm/mysql",
    "@mikro-orm/mariadb",
    "@mikro-orm/mongodb",
  ],
});
