import { holdRequestSchema } from "@challenge/shared";
import { Body, Controller, Delete, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { parse } from "./errors.ts";
import { HoldsService } from "./holds.service.ts";

@Controller("holds")
@UseGuards(RolesGuard)
@Roles("student")
export class HoldsController {
  constructor(private readonly holds: HoldsService) {}

  @Post()
  async hold(@Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<void> {
    await this.holds.hold(request.user.id, parse(holdRequestSchema, body).blockId);
  }

  @Delete()
  @HttpCode(204)
  release(@Req() request: AuthenticatedRequest): Promise<void> {
    return this.holds.release(request.user.id);
  }
}
