import { publishBlockRequestSchema, type Block } from "@challenge/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { AvailabilityService } from "./availability.service.ts";
import { parse } from "./errors.ts";

@Controller("blocks")
@UseGuards(RolesGuard)
@Roles("coach")
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Post()
  publish(@Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<Block> {
    return this.availability.publish(request.user, parse(publishBlockRequestSchema, body));
  }

  @Get()
  list(@Req() request: AuthenticatedRequest): Promise<Block[]> {
    return this.availability.list(request.user);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(@Req() request: AuthenticatedRequest, @Param("id") id: string): Promise<void> {
    return this.availability.remove(request.user, id);
  }
}
