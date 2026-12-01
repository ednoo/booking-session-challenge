import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module.ts";
import { OutboxModule } from "../outbox/outbox.module.ts";
import { InAppChannel } from "./in-app.channel.ts";
import { NotificationsController } from "./notifications.controller.ts";
import { NotificationsService } from "./notifications.service.ts";

@Module({
  imports: [IdentityModule, OutboxModule],
  controllers: [NotificationsController],
  providers: [InAppChannel, NotificationsService],
})
export class NotificationsModule {}
