import { Module } from "@nestjs/common";
import { EnrollmentModule } from "./enrollment/enrollment.module.ts";
import { HealthController } from "./health.controller.ts";
import { IdentityModule } from "./identity/identity.module.ts";
import { NotificationsModule } from "./notifications/notifications.module.ts";
import { OutboxModule } from "./outbox/outbox.module.ts";
import { PrismaModule } from "./prisma.module.ts";
import { SchedulingModule } from "./scheduling/scheduling.module.ts";

@Module({
  imports: [
    PrismaModule,
    OutboxModule,
    IdentityModule,
    EnrollmentModule,
    SchedulingModule,
    NotificationsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
