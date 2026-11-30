import { Module } from "@nestjs/common";
import { EnrollmentModule } from "./enrollment/enrollment.module.ts";
import { HealthController } from "./health.controller.ts";
import { IdentityModule } from "./identity/identity.module.ts";
import { PrismaModule } from "./prisma.module.ts";

@Module({
  imports: [PrismaModule, IdentityModule, EnrollmentModule],
  controllers: [HealthController],
})
export class AppModule {}
