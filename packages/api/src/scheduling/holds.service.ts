import { Inject, Injectable, NotFoundException, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { PrismaClient } from "../prisma.ts";
import { fail } from "./errors.ts";

export const DEFAULT_HOLD_TTL_MS = 120_000;

/** The hold lifetime; a class so tests can shorten it. */
@Injectable()
export class HoldConfig {
  ttlMs = DEFAULT_HOLD_TTL_MS;
}

/**
 * Takes the slot unless another student has it, and drops this student's previous hold, in one step.
 * KEYS: hold:{block}, student-hold:{student}. ARGV: student, block, ttl.
 */
const HOLD = `
local owner = redis.call('GET', KEYS[1])
if owner and owner ~= ARGV[1] then return 0 end
local previous = redis.call('GET', KEYS[2])
if previous and previous ~= ARGV[2] then
  local key = 'hold:' .. previous
  if redis.call('GET', key) == ARGV[1] then redis.call('DEL', key) end
end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[3])
redis.call('SET', KEYS[2], ARGV[2], 'PX', ARGV[3])
return 1`;

/**
 * Frees the student's hold, only while it is still theirs (an expired holder must not free the next
 * holder's). ARGV[2], when not empty, limits the release to that block.
 * KEYS: student-hold:{student}. ARGV: student, block or "".
 */
const RELEASE = `
local block = redis.call('GET', KEYS[1])
if not block then return 0 end
if ARGV[2] ~= '' and ARGV[2] ~= block then return 0 end
local key = 'hold:' .. block
if redis.call('GET', key) == ARGV[1] then redis.call('DEL', key) end
redis.call('DEL', KEYS[1])
return 1`;

/**
 * Slot holds. Redis is speed only: a failed call is skipped by booking and listing (fail open) and
 * reported as HoldsUnavailable when a student asks for a hold.
 */
@Injectable()
export class HoldsService implements OnApplicationShutdown {
  constructor(
    @Inject(Redis) private readonly redis: Redis,
    private readonly config: HoldConfig,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async hold(studentId: string, blockId: string): Promise<void> {
    const block = await this.prisma.schedulingBlock.findUnique({
      where: { id: blockId },
      include: { sessions: { where: { status: "booked" }, take: 1 } },
    });
    if (block === null) throw new NotFoundException();
    if (block.sessions.length > 0) throw fail(409, "SlotTaken");
    let won: unknown;
    try {
      won = await this.redis.eval(
        HOLD,
        2,
        `hold:${blockId}`,
        `student-hold:${studentId}`,
        studentId,
        blockId,
        this.config.ttlMs,
      );
    } catch {
      throw fail(503, "HoldsUnavailable");
    }
    if (won !== 1) throw fail(409, "SlotHeld");
  }

  async release(studentId: string, blockId = ""): Promise<void> {
    try {
      await this.redis.eval(RELEASE, 1, `student-hold:${studentId}`, studentId, blockId);
    } catch {
      throw fail(503, "HoldsUnavailable");
    }
  }

  /** Who holds each block now; blocks nobody holds (or all of them, if Redis fails) are absent. */
  async holders(blockIds: string[]): Promise<Map<string, string>> {
    const holders = new Map<string, string>();
    if (blockIds.length === 0) return holders;
    try {
      const values = await this.redis.mget(blockIds.map((id) => `hold:${id}`));
      blockIds.forEach((id, index) => {
        const holder = values[index];
        if (holder !== null && holder !== undefined) holders.set(id, holder);
      });
    } catch {
      // Fail open: the database still decides at booking time.
    }
    return holders;
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
