import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { authSecret } from "./identity/token.ts";

// Same rule as prisma.config.ts: the file for NODE_ENV is optional, the shell wins.
try {
  process.loadEnvFile(
    new URL(`../../../.env.${process.env["NODE_ENV"] ?? "development"}`, import.meta.url),
  );
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

authSecret(); // fail at boot, not on the first login

const app = await NestFactory.create(AppModule);
// The browser loads the web app from another origin (WEB_ORIGIN, comma-separated), so it calls the API cross-origin.
app.enableCors({ origin: process.env["WEB_ORIGIN"]?.split(",") ?? false });
app.enableShutdownHooks();
await app.listen(process.env["PORT"] ?? 3000);
