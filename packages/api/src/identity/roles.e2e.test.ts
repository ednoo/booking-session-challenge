import type { Role } from "@challenge/shared";
import { Controller, Get, Module, UseGuards, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createPrismaClient } from "../prisma.ts";
import { PrismaModule } from "../prisma.module.ts";
import { IdentityModule } from "./identity.module.ts";
import { Roles } from "./roles.decorator.ts";
import { RolesGuard } from "./roles.guard.ts";
import { authSecret, signToken } from "./token.ts";

@Controller("test-roles")
@UseGuards(RolesGuard)
class ProbeController {
  @Get("coach")
  @Roles("coach")
  coach(): string {
    return "ok";
  }

  @Get("enrollment")
  @Roles("enrollment")
  enrollment(): string {
    return "ok";
  }

  @Get("admin")
  @Roles("admin")
  admin(): string {
    return "ok";
  }

  @Get("student")
  @Roles("student")
  student(): string {
    return "ok";
  }
}

@Module({ imports: [PrismaModule, IdentityModule], controllers: [ProbeController] })
class ProbeModule {}

const prisma = createPrismaClient();
let app: INestApplication;
let url: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
  app = moduleRef.createNestApplication();
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
});

beforeEach(async () => {
  await prisma.identityUser.deleteMany();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function call(route: string, as?: Role): Promise<number> {
  const headers: Record<string, string> = {};
  if (as !== undefined) {
    const user = await prisma.identityUser.create({
      data: { name: `A ${as}`, role: as, timeZone: "America/Toronto" },
    });
    headers.authorization = `Bearer ${signToken(user.id, authSecret(), Date.now())}`;
  }
  return (await fetch(`${url}/test-roles/${route}`, { headers })).status;
}

test("a route allowing coach lets a coach in", async () => {
  expect(await call("coach", "coach")).toBe(200);
});

test("a route allowing coach refuses a student", async () => {
  expect(await call("coach", "student")).toBe(403);
});

test("an admin acts as enrollment", async () => {
  expect(await call("enrollment", "admin")).toBe(200);
});

test("enrollment is not admin", async () => {
  expect(await call("admin", "enrollment")).toBe(403);
});

test("a caller without a token gets 401, not 403", async () => {
  expect(await call("student")).toBe(401);
});
