import { defineConfig, env } from "prisma/config";

// The environment file is chosen by NODE_ENV. Variables already set in the shell win, and a
// missing file (e.g. inside the image) falls back to the shell alone.
try {
  process.loadEnvFile(
    new URL(`../../.env.${process.env["NODE_ENV"] ?? "development"}`, import.meta.url),
  );
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: env("DATABASE_URL") },
});
