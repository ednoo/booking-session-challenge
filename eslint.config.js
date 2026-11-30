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
  {
    // Enrollment moves to another system: outside its folder, only the port and module are visible.
    files: ["packages/api/src/**/*.ts"],
    ignores: ["packages/api/src/enrollment/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/enrollment/*",
                "!**/enrollment/enrollment.port.ts",
                "!**/enrollment/enrollment.module.ts",
              ],
              message: "Import enrollment only through enrollment.port.ts or enrollment.module.ts.",
            },
          ],
        },
      ],
    },
  },
);
