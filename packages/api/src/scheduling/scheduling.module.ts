import { Module } from "@nestjs/common";
import { EnrollmentModule } from "../enrollment/enrollment.module.ts";
import { IdentityModule } from "../identity/identity.module.ts";
import { AvailabilityController } from "./availability.controller.ts";
import { AvailabilityService } from "./availability.service.ts";
import { BookingController } from "./booking.controller.ts";
import { BookingService } from "./booking.service.ts";
import { Clock, SystemClock } from "./clock.ts";

@Module({
  imports: [IdentityModule, EnrollmentModule],
  controllers: [AvailabilityController, BookingController],
  providers: [{ provide: Clock, useClass: SystemClock }, AvailabilityService, BookingService],
})
export class SchedulingModule {}
