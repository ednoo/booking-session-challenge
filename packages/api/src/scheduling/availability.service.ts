import {
  publishBlockRequestSchema,
  type Block,
  type PublishBlockRequest,
  type User,
} from "@challenge/shared";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaClient } from "../prisma.ts";
import { Clock } from "./clock.ts";
import { fail, parse, pgCode } from "./errors.ts";
import { InvalidLocalTime, localToInstant } from "./time-zone.ts";

interface BlockRow {
  id: string;
  coachId: string;
  startsAt: Date;
  endsAt: Date;
}

export function toBlock(row: BlockRow, booked: boolean): Block {
  return {
    id: row.id,
    coachId: row.coachId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    booked,
  };
}

@Injectable()
export class AvailabilityService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    private readonly clock: Clock,
  ) {}

  async publish(coach: User, body: unknown): Promise<Block> {
    const request: PublishBlockRequest = parse(publishBlockRequestSchema, body);
    let startsAt: Date;
    try {
      startsAt = localToInstant(request.localStart, coach.timeZone);
    } catch (error) {
      if (error instanceof InvalidLocalTime) throw fail(422, "InvalidLocalTime");
      throw error;
    }
    if (startsAt <= this.clock.now()) throw fail(422, "BlockInThePast");
    const endsAt = new Date(startsAt.getTime() + request.minutes * 60_000);
    try {
      return toBlock(
        await this.prisma.schedulingBlock.create({ data: { coachId: coach.id, startsAt, endsAt } }),
        false,
      );
    } catch (error) {
      if (pgCode(error) === "23P01") throw fail(409, "BlockOverlaps");
      throw error;
    }
  }

  async list(coach: User): Promise<Block[]> {
    const rows = await this.prisma.schedulingBlock.findMany({
      where: { coachId: coach.id },
      orderBy: { startsAt: "asc" },
      include: { sessions: { where: { status: "booked" }, select: { id: true } } },
    });
    return rows.map((row) => toBlock(row, row.sessions.length > 0));
  }

  async remove(coach: User, id: string): Promise<void> {
    try {
      const { count } = await this.prisma.schedulingBlock.deleteMany({
        where: { id: uuidOrNever(id), coachId: coach.id },
      });
      if (count === 0) throw new NotFoundException();
    } catch (error) {
      if (pgCode(error) === "23503") throw fail(409, "BlockHasSession");
      throw error;
    }
  }
}

/** A malformed id can never match a row; give Postgres a valid uuid that matches nothing. */
export function uuidOrNever(id: string): string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id
    : "00000000-0000-0000-0000-000000000000";
}
