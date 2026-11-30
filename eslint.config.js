import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["**/node_modules/**", "**/dist/**", "packages/api/src/generated/**"] },
  {
    files: ["packages/**/*.{ts,tsx}", "vitest.config.ts"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    // Already in recommendedTypeChecked; kept explicit because CLAUDE.md mandates it.
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
);
