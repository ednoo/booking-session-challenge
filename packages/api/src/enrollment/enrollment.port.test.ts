import { Test, type TestingModule } from "@nestjs/testing";
import { afterAll, beforeAll, expect, test } from "vitest";
import { PrismaModule } from "../prisma.module.ts";
import { EnrollmentModule } from "./enrollment.module.ts";
import { EnrollmentPort } from "./enrollment.port.ts";

let moduleRef: TestingModule;
let port: EnrollmentPort;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [PrismaModule, EnrollmentModule],
  }).compile();
  port = moduleRef.get(EnrollmentPort);
});

afterAll(async () => {
  await moduleRef.close();
});

test("a student with no enrollment row reads as null, not active", async () => {
  expect(await port.statusOf("00000000-0000-4000-8000-000000000000")).toBeNull();
});

test("an id that is not a UUID reads as null instead of failing", async () => {
  expect(await port.statusOf("not-a-uuid")).toBeNull();
  expect(await port.suspend("not-a-uuid")).toBeNull();
  expect(await port.reactivate("not-a-uuid")).toBeNull();
});
