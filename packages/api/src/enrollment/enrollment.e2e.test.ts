import type { Role } from "@challenge/shared";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { AppModule } from "../app.module.ts";
import { authSecret, signToken } from "../identity/token.ts";
import { createPrismaClient } from "../prisma.ts";
import { EnrollmentPort } from "./enrollment.port.ts";

const prisma = createPrismaClient();
let app: INestApplication;
let url: string;

const activeId = "11111111-1111-4111-8111-111111111111";
const suspendedId = "22222222-2222-4222-8222-222222222222";
const unknownId = "33333333-3333-4333-8333-333333333333";

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
});

beforeEach(async () => {
  await prisma.identityUser.deleteMany();
  await prisma.enrollmentStudent.deleteMany();
  await prisma.enrollmentStudent.createMany({
    data: [
      { studentId: activeId, status: "active" },
      { studentId: suspendedId, status: "suspended" },
    ],
  });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function request(method: "GET" | "POST", path: string, as: Role) {
  const user = await prisma.identityUser.create({
    data: { name: `A ${as}`, role: as, timeZone: "America/Toronto" },
  });
  const response = await fetch(`${url}/enrollment/students${path}`, {
    method,
    headers: { authorization: `Bearer ${signToken(user.id, authSecret(), Date.now())}` },
  });
  const text = await response.text();
  return { status: response.status, body: text === "" ? null : (JSON.parse(text) as unknown) };
}

const suspend = (id: string, as: Role = "enrollment") => request("POST", `/${id}/suspend`, as);
const reactivate = (id: string, as: Role = "enrollment") =>
  request("POST", `/${id}/reactivate`, as);
const statusInDb = async (id: string) =>
  (await prisma.enrollmentStudent.findUnique({ where: { studentId: id } }))?.status;

test("enrollment lists students with their ids and statuses", async () => {
  const { status, body } = await request("GET", "", "enrollment");

  expect(status).toBe(200);
  expect(body).toEqual([
    { studentId: activeId, status: "active" },
    { studentId: suspendedId, status: "suspended" },
  ]);
});

test("enrollment suspends an active student", async () => {
  const { status, body } = await suspend(activeId);

  expect(status).toBe(200);
  expect(body).toEqual({ studentId: activeId, status: "suspended" });
  expect(((await request("GET", "", "enrollment")).body as { status: string }[])[0]?.status).toBe(
    "suspended",
  );
});

test("admin can suspend too", async () => {
  expect((await suspend(activeId, "admin")).status).toBe(200);
  expect(await statusInDb(activeId)).toBe("suspended");
});

test("a student cannot suspend anyone", async () => {
  expect((await suspend(activeId, "student")).status).toBe(403);
  expect(await statusInDb(activeId)).toBe("active");
});

test("suspending twice is a no-op", async () => {
  const { status, body } = await suspend(suspendedId);

  expect(status).toBe(200);
  expect(body).toEqual({ studentId: suspendedId, status: "suspended" });
});

test("suspending someone who is not enrolled is a 404", async () => {
  expect((await suspend(unknownId)).status).toBe(404);
  expect((await suspend("not-a-uuid")).status).toBe(404);
});

test("enrollment reactivates a suspended student", async () => {
  const { status, body } = await reactivate(suspendedId);

  expect(status).toBe(200);
  expect(body).toEqual({ studentId: suspendedId, status: "active" });
});

test("reactivating an active student is a no-op", async () => {
  const { status, body } = await reactivate(activeId);

  expect(status).toBe(200);
  expect(body).toEqual({ studentId: activeId, status: "active" });
});

test("the port reflects a suspension made over HTTP, and the reactivation", async () => {
  const port = app.get(EnrollmentPort);

  await suspend(activeId);
  expect(await port.statusOf(activeId)).toBe("suspended");

  await reactivate(activeId);
  expect(await port.statusOf(activeId)).toBe("active");
});

async function ownStatus(status: "active" | "suspended") {
  const student = await prisma.identityUser.create({
    data: { name: "A student", role: "student", timeZone: "America/Toronto" },
  });
  await prisma.enrollmentStudent.create({ data: { studentId: student.id, status } });
  const response = await fetch(`${url}/enrollment/students/me`, {
    headers: { authorization: `Bearer ${signToken(student.id, authSecret(), Date.now())}` },
  });
  return { studentId: student.id, status: response.status, body: await response.json() };
}

test("a suspended student reads their own status", async () => {
  const { studentId, status, body } = await ownStatus("suspended");
  expect(status).toBe(200);
  expect(body).toEqual({ studentId, status: "suspended" });
});

test("an active student reads their own status", async () => {
  const { studentId, status, body } = await ownStatus("active");
  expect(status).toBe(200);
  expect(body).toEqual({ studentId, status: "active" });
});
