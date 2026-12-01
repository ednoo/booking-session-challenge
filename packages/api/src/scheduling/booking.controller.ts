import { bookRequestSchema, slotsQuerySchema, type Session, type Slot } from "@challenge/shared";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { BookingService } from "./booking.service.ts";
import { parse } from "./errors.ts";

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
    const { week: date } = parse(slotsQuerySchema, { week });
    return this.booking.slots(request.user, coachId, date);
  }

  @Post("sessions")
  async book(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: { status(code: number): unknown },
  ): Promise<Session> {
    const { session, created } = await this.booking.book(
      request.user,
      parse(bookRequestSchema, body).blockId,
    );
    response.status(created ? 201 : 200);
    return session;
  }

  @Post("sessions/:id/cancel")
  @HttpCode(200)
  cancel(@Req() request: AuthenticatedRequest, @Param("id") id: string): Promise<Session> {
    return this.booking.cancel(request.user, id);
  }

  @Get("sessions")
  list(@Req() request: AuthenticatedRequest): Promise<Session[]> {
    return this.booking.list(request.user);
  }
}
