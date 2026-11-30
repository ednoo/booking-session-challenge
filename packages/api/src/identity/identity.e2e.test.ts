import { userSchema, type User } from "@challenge/shared";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { AppModule } from "../app.module.ts";
import { createPrismaClient } from "../prisma.ts";
import { authSecret, signToken, TOKEN_LIFETIME_MS } from "./token.ts";

const prisma = createPrismaClient();
let app: INestApplication;
let url: string;

const toronto = { name: "Tora Student", role: "student", timeZone: "America/Toronto" } as const;
const paris = { name: "Pia Coach", role: "coach", timeZone: "Europe/Paris" } as const;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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

async function login(userId: string): Promise<string> {
  const response = await post("/login", { userId });
  return ((await response.json()) as { token: string }).token;
}

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${url}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function me(token?: string): Promise<Response> {
  return fetch(
    `${url}/me`,
    token === undefined ? {} : { headers: { authorization: `Bearer ${token}` } },
  );
}

test("anyone can list accounts with id, name, role and time zone", async () => {
  const [a, b] = await Promise.all([
    prisma.identityUser.create({ data: toronto }),
    prisma.identityUser.create({ data: paris }),
  ]);

  const response = await fetch(`${url}/users`);

  expect(response.status).toBe(200);
  const users = ((await response.json()) as unknown[]).map((user) => userSchema.parse(user));
  expect(users).toHaveLength(2);
  expect(users).toContainEqual({ id: a.id, ...toronto });
  expect(users).toContainEqual({ id: b.id, ...paris });
});

test("a known user logs in and receives a token and the user", async () => {
  const row = await prisma.identityUser.create({ data: toronto });

  const response = await post("/login", { userId: row.id });

  expect(response.status).toBe(201);
  const body = (await response.json()) as { token: string; user: User };
  expect(body.token).toEqual(expect.any(String));
  expect(body.user).toEqual({ id: row.id, ...toronto });
});

test.each([
  ["unknown", "00000000-0000-4000-8000-0000000000ff"],
  ["malformed", "not-a-uuid"],
])("login with an %s user id is 401", async (_name, userId) => {
  expect((await post("/login", { userId })).status).toBe(401);
});

test("GET /me with a valid token returns that user", async () => {
  const row = await prisma.identityUser.create({ data: paris });
  const token = await login(row.id);

  const response = await me(token);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ id: row.id, ...paris });
});

test("GET /me without a token is 401", async () => {
  expect((await me()).status).toBe(401);
});

test("GET /me with a tampered token is 401", async () => {
  const row = await prisma.identityUser.create({ data: toronto });
  const other = await prisma.identityUser.create({ data: paris });
  const [, signature] = (await login(row.id)).split(".");
  const [otherPayload] = (await login(other.id)).split(".");

  expect((await me(`${otherPayload}.${signature}`)).status).toBe(401);
});

test("GET /me with an expired token is 401", async () => {
  const row = await prisma.identityUser.create({ data: toronto });
  const issuedLongAgo = Date.now() - TOKEN_LIFETIME_MS - 1000;

  expect((await me(signToken(row.id, authSecret(), issuedLongAgo))).status).toBe(401);
});

test("GET /me for a user that no longer exists is 401", async () => {
  const row = await prisma.identityUser.create({ data: toronto });
  const token = await login(row.id);
  await prisma.identityUser.delete({ where: { id: row.id } });

  expect((await me(token)).status).toBe(401);
});
