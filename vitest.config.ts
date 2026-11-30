import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*"],
    globalSetup: ["packages/api/src/testing/global-setup.ts"],
  },
});
