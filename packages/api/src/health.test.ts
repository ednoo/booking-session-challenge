import { healthSchema } from "@challenge/shared";
import { Test } from "@nestjs/testing";
import { expect, test } from "vitest";
import { AppModule } from "./app.module.ts";

test("GET /health answers ok", async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  await app.listen(0, "127.0.0.1");
  try {
    const response = await fetch(`${await app.getUrl()}/health`);
    expect(response.status).toBe(200);
    expect(healthSchema.parse(await response.json())).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});
