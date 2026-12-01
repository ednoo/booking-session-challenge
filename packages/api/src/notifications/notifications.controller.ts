import type { Notification } from "@challenge/shared";
import { Controller, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { NotificationsService } from "./notifications.service.ts";

@Controller("notifications")
@UseGuards(RolesGuard)
@Roles("student", "coach", "enrollment")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest): Promise<Notification[]> {
    return this.notifications.list(request.user.id);
  }

  @Post(":id/read")
  @HttpCode(200)
  read(@Req() request: AuthenticatedRequest, @Param("id") id: string): Promise<Notification> {
    return this.notifications.markRead(request.user.id, id);
  }
}
