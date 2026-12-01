import type { StudentEnrollment } from "@challenge/shared";
import {
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Roles } from "../identity/roles.decorator.ts";
import { RolesGuard, type AuthenticatedRequest } from "../identity/roles.guard.ts";
import { EnrollmentPort } from "./enrollment.port.ts";

/** Staff routes. They go through the port, like any other caller, so a remote adapter changes nothing here. */
@Controller("enrollment/students")
@UseGuards(RolesGuard)
@Roles("enrollment")
export class EnrollmentController {
  constructor(private readonly enrollment: EnrollmentPort) {}

  @Get()
  list(): Promise<StudentEnrollment[]> {
    return this.enrollment.list();
  }

  /** A student's own status, so the web app can say booking is unavailable before a booking is refused. */
  @Get("me")
  @Roles("student")
  async own(@Req() request: AuthenticatedRequest): Promise<StudentEnrollment> {
    const status = await this.enrollment.statusOf(request.user.id);
    if (status === null) throw new NotFoundException();
    return { studentId: request.user.id, status };
  }

  @Post(":id/suspend")
  @HttpCode(200)
  async suspend(@Param("id") id: string): Promise<StudentEnrollment> {
    return found(await this.enrollment.suspend(id));
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  async reactivate(@Param("id") id: string): Promise<StudentEnrollment> {
    return found(await this.enrollment.reactivate(id));
  }
}

function found(result: StudentEnrollment | null): StudentEnrollment {
  if (result === null) throw new NotFoundException();
  return result;
}
