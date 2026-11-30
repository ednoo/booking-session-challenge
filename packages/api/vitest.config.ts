import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests share one test database, so files run one after another.
  test: { fileParallelism: false },
});
