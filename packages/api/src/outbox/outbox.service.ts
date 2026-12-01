import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.ts";

/** The transaction client Prisma hands to `$transaction` callbacks. */
export type Tx = Prisma.TransactionClient;

@Injectable()
export class OutboxService {
  /** Records an event in the caller's transaction: it exists if and only if the caller commits. */
  async add(tx: Tx, type: string, payload: Prisma.InputJsonObject): Promise<void> {
    await tx.outboxEvent.create({ data: { type, payload } });
  }
}
