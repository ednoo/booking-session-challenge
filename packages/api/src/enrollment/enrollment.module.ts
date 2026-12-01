import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.ts";
import { OutboxModule } from "../outbox/outbox.module.ts";
import { EnrollmentController } from "./enrollment.controller.ts";
import { EnrollmentPort } from "./enrollment.port.ts";
import { PostgresEnrollment } from "./postgres-enrollment.ts";

@Module({
  imports: [IdentityModule, OutboxModule],
  controllers: [EnrollmentController],
  providers: [{ provide: EnrollmentPort, useClass: PostgresEnrollment }],
  exports: [EnrollmentPort],
})
export class EnrollmentModule {}
