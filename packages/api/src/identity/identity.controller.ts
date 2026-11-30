import { loginRequestSchema, type User } from "@challenge/shared";
import { Body, Controller, Get, Post, Req, UnauthorizedException, UseGuards } from "@nestjs/common";
import { RolesGuard, type AuthenticatedRequest } from "./roles.guard.ts";
import { authSecret, signToken } from "./token.ts";
import { UsersRepository } from "./users.repository.ts";

@Controller()
export class IdentityController {
  constructor(private readonly users: UsersRepository) {}

  @Get("users")
  list(): Promise<User[]> {
    return this.users.list();
  }

  @Post("login")
  async login(@Body() body: unknown): Promise<{ token: string; user: User }> {
    const parsed = loginRequestSchema.safeParse(body);
    const user = parsed.success ? await this.users.find(parsed.data.userId) : null;
    if (user === null) throw new UnauthorizedException();
    return { token: signToken(user.id, authSecret(), Date.now()), user };
  }

  @Get("me")
  @UseGuards(RolesGuard)
  me(@Req() request: AuthenticatedRequest): User {
    return request.user;
  }
}
