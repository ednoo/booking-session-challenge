import { Module } from "@nestjs/common";
import { Redis } from "ioredis";
import { EnrollmentModule } from "../enrollment/enrollment.module.ts";
import { IdentityModule } from "../identity/identity.module.ts";
import { OutboxModule } from "../outbox/outbox.module.ts";
import { AvailabilityController } from "./availability.controller.ts";
import { AvailabilityService } from "./availability.service.ts";
import { BookingController } from "./booking.controller.ts";
import { BookingService } from "./booking.service.ts";
import { Clock, SystemClock } from "./clock.ts";
import { HoldsController } from "./holds.controller.ts";
import { HoldConfig, HoldsService } from "./holds.service.ts";
import { createRedis } from "./redis.ts";
import { StudentSuspendedHandler } from "./student-suspended.handler.ts";

@Module({
  imports: [IdentityModule, EnrollmentModule, OutboxModule],
  controllers: [AvailabilityController, BookingController, HoldsController],
  providers: [
    { provide: Clock, useClass: SystemClock },
    AvailabilityService,
    BookingService,
    HoldConfig,
    HoldsService,
    {
      provide: Redis,
      useFactory: () => {
        const url = process.env["REDIS_URL"];
        if (url === undefined) throw new Error("REDIS_URL is not set");
        return createRedis(url);
      },
    },
    StudentSuspendedHandler,
  ],
})
export class SchedulingModule {}
