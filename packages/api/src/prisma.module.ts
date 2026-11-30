import { Global, Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { createPrismaClient, PrismaClient } from "./prisma.ts";

/** Owns the one process-wide client; feature modules inject `PrismaClient` and never disconnect it. */
@Global()
@Module({
  providers: [{ provide: PrismaClient, useFactory: createPrismaClient }],
  exports: [PrismaClient],
})
export class PrismaModule implements OnModuleDestroy {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
