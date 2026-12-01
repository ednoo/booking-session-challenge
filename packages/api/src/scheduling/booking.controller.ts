import type { Session, Slot } from "@challenge/shared";
import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { BookingService } from "./booking.service.ts";

@Controller()
@UseGuards(RolesGuard)
@Roles("student")
export class BookingController {
  constructor(private readonly booking: BookingService) {}

  @Get("coaches/:coachId/slots")
  slots(
    @Req() request: AuthenticatedRequest,
    @Param("coachId") coachId: string,
    @Query("week") week: unknown,
  ): Promise<Slot[]> {
    return this.booking.slots(request.user, coachId, week);
  }

  @Post("sessions")
  async book(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: { status(code: number): unknown },
  ): Promise<Session> {
    const { session, created } = await this.booking.book(request.user, body);
    response.status(created ? 201 : 200);
    return session;
  }

  @Get("sessions")
  list(@Req() request: AuthenticatedRequest): Promise<Session[]> {
    return this.booking.list(request.user);
  }
}
