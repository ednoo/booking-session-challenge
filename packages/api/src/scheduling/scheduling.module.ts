import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.ts";
import { AvailabilityController } from "./availability.controller.ts";
import { AvailabilityService } from "./availability.service.ts";
import { Clock, SystemClock } from "./clock.ts";

@Module({
  imports: [IdentityModule],
  controllers: [AvailabilityController],
  providers: [{ provide: Clock, useClass: SystemClock }, AvailabilityService],
})
export class SchedulingModule {}
