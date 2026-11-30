import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller.ts";
import { IdentityModule } from "./identity/identity.module.ts";
import { PrismaModule } from "./prisma.module.ts";

@Module({ imports: [PrismaModule, IdentityModule], controllers: [HealthController] })
export class AppModule {}
