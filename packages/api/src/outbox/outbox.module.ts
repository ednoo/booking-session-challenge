import { Global, Module } from "@nestjs/common";
import { OutboxRelay } from "./outbox.relay.ts";
import { OutboxService } from "./outbox.service.ts";

@Global()
@Module({
  providers: [OutboxService, OutboxRelay],
  exports: [OutboxService, OutboxRelay],
})
export class OutboxModule {}
