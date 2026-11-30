import { Module } from "@nestjs/common";
import { IdentityController } from "./identity.controller.ts";
import { RolesGuard } from "./roles.guard.ts";
import { UsersRepository } from "./users.repository.ts";

@Module({
  controllers: [IdentityController],
  providers: [UsersRepository, RolesGuard],
  exports: [RolesGuard, UsersRepository],
})
export class IdentityModule {}
