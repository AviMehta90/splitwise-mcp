import { defineConfig } from "cf/config";
export default defineConfig({
  worker: {
    name: "splitwise-mcp",
    entrypoint: "./src/index.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"]
  }
});
