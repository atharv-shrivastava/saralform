import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@formsaathi/contracts": path.resolve(__dirname, "packages/contracts/src/index.ts"),
      "@formsaathi/intelligence": path.resolve(__dirname, "services/intelligence/src/index.ts"),
      "@formsaathi/api-intelligence": path.resolve(
        __dirname,
        "apps/api/src/modules/intelligence/index.ts"
      )
    }
  },
  test: {
    environment: "node",
    include: [
      "packages/contracts/**/*.test.ts",
      "services/intelligence/**/*.test.ts",
      "apps/api/src/modules/intelligence/**/*.test.ts"
    ]
  }
});
