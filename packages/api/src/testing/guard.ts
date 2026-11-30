type Env = Record<string, string | undefined>;

const TEST_DATABASE = "challenge_test";
const LOCAL_HOSTS = ["db", "redis", "localhost", "127.0.0.1"];

function parse(url: string | undefined): URL | undefined {
  try {
    return url === undefined ? undefined : new URL(url);
  } catch {
    return undefined;
  }
}

/**
 * Aborts a test run before any data is touched unless it targets the test databases:
 * Postgres database `challenge_test` and Redis logical database 1, both on the local stack.
 */
export function assertTestEnvironment(env: Env): void {
  const database = parse(env["DATABASE_URL"]);
  const databaseName = database?.pathname.slice(1);
  if (databaseName !== TEST_DATABASE || !LOCAL_HOSTS.includes(database?.hostname ?? "")) {
    throw new Error(
      `Test environment guard: DATABASE_URL must be "${TEST_DATABASE}" on a local host (${LOCAL_HOSTS.join(", ")}), got ${
        database === undefined ? "none" : `"${databaseName ?? ""}" on "${database.hostname}"`
      }.`,
    );
  }

  const redis = parse(env["REDIS_URL"]);
  if (redis?.pathname !== "/1" || !LOCAL_HOSTS.includes(redis.hostname)) {
    throw new Error(
      `Test environment guard: REDIS_URL must select Redis database /1 (development uses /0) on a local host, got ${
        redis === undefined ? "none" : `"${redis.pathname}" on "${redis.hostname}"`
      }.`,
    );
  }
}
