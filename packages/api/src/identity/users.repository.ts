import { userSchema, type User } from "@challenge/shared";
import { Inject, Injectable } from "@nestjs/common";
import { PrismaClient } from "../prisma.ts";

@Injectable()
export class UsersRepository {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async list(): Promise<User[]> {
    const rows = await this.prisma.identityUser.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
    });
    return rows.map(toUser);
  }

  async find(id: string): Promise<User | null> {
    const row = await this.prisma.identityUser.findUnique({ where: { id } });
    return row === null ? null : toUser(row);
  }
}

function toUser(row: { id: string; name: string; role: string; timeZone: string }): User {
  return userSchema.parse({ id: row.id, name: row.name, role: row.role, timeZone: row.timeZone });
}
