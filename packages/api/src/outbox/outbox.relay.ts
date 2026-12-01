import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { PrismaClient } from "../prisma.ts";
import type { Tx } from "./outbox.service.ts";

export interface OutboxEvent {
  id: string;
  type: string;
  payload: unknown;
}

/** Runs inside the relay's transaction, so its writes commit together with "processed". */
export type OutboxHandler = (event: OutboxEvent, tx: Tx) => Promise<void>;

const POLL_MS = 500;

/**
 * Delivers recorded events at least once, oldest first, one event per transaction. A handler that
 * throws rolls that event back; it is retried on the next run. Handlers must be idempotent.
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly handlers = new Map<string, OutboxHandler[]>();
  private readonly log = new Logger(OutboxRelay.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> = Promise.resolve();

  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  subscribe(type: string, handler: OutboxHandler): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  /** Tests call `drain()`; the poller is off under `NODE_ENV=test` to keep them deterministic. */
  onApplicationBootstrap(): void {
    if (process.env["NODE_ENV"] === "test") return;
    this.timer = setInterval(() => {
      this.drain().catch((error: unknown) => this.log.error(`relay run failed: ${String(error)}`));
    }, POLL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer !== undefined) clearInterval(this.timer);
    await this.running;
  }

  /** Delivers every unprocessed event, then returns. Runs never overlap inside one process. */
  drain(): Promise<void> {
    // A failed run rejects to its caller only; the chain carries on so the next run still happens.
    const run = this.running.then(() => this.drainAll());
    this.running = run.catch(() => undefined);
    return run;
  }

  private async drainAll(): Promise<void> {
    while (await this.deliverNext()) {
      // keep going until nothing is left
    }
  }

  private deliverNext(): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; type: string; payload: unknown }[]>`
        SELECT id, type, payload FROM outbox_events WHERE processed_at IS NULL
        ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`;
      const row = rows[0];
      if (row === undefined) return false;
      for (const handler of this.handlers.get(row.type) ?? []) await handler(row, tx);
      await tx.outboxEvent.update({ where: { id: row.id }, data: { processedAt: new Date() } });
      return true;
    });
  }
}
