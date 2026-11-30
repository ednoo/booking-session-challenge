import { execFileSync } from "node:child_process";
import { assertTestEnvironment } from "./guard.ts";

/**
 * Creates the test database if it is missing, applies migrations (`migrate deploy` creates a
 * missing database) and generates the Prisma client. Guarded first, so it can never touch the
 * development database.
 */
export function prepareTestDatabase(): void {
  // Variables already set in the shell win, so a stray DATABASE_URL is seen (and refused) here.
  process.loadEnvFile(new URL("../../../../.env.test", import.meta.url));
  assertTestEnvironment(process.env);

  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: new URL("../../", import.meta.url),
    env: { ...process.env, NODE_ENV: "test" },
    stdio: "inherit",
  });
  // Tests import the generated Prisma client, so it must exist before any test runs.
  execFileSync("pnpm", ["exec", "prisma", "generate"], {
    cwd: new URL("../../", import.meta.url),
    stdio: "inherit",
  });
}

if (import.meta.main) prepareTestDatabase();
