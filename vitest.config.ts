import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `@/` → project root, so tests resolve the same alias Next uses.
export default defineConfig({
  test: {
    include: ["**/*.{test,spec}.ts"],
    environment: "node",
  },
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
});
