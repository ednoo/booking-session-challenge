import { HttpException, UnprocessableEntityException } from "@nestjs/common";

/** An error body of the form `{ statusCode, error: "<Code>" }`. */
export function fail(status: number, code: string): HttpException {
  return new HttpException({ statusCode: status, error: code }, status);
}

/** Parses a request body or query with a shared contract; anything invalid is 422. */
export function parse<T>(schema: { parse(input: unknown): T }, input: unknown): T {
  try {
    return schema.parse(input);
  } catch {
    throw new UnprocessableEntityException({ statusCode: 422, error: "InvalidRequest" });
  }
}

const KIND_CODES: Record<string, string> = {
  UniqueConstraintViolation: "23505",
  ForeignKeyConstraintViolation: "23503",
  RestrictViolation: "23503",
};

/**
 * The Postgres SQLSTATE behind a Prisma error. The pg adapter reports well-known violations by
 * `kind` and the rest (exclusion, 23P01) with the raw code.
 */
export function pgCode(error: unknown): string | undefined {
  const meta = (error as { meta?: { driverAdapterError?: { cause?: unknown } } } | null)?.meta;
  const cause = meta?.driverAdapterError?.cause as
    { kind?: string; originalCode?: string; code?: string } | undefined;
  if (cause === undefined) return undefined;
  return (cause.kind ? KIND_CODES[cause.kind] : undefined) ?? cause.code ?? cause.originalCode;
}
