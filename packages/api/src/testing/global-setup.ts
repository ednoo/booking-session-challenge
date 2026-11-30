import { prepareTestDatabase } from "./prepare.ts";

// Every Vitest run, however it is started, guards and migrates the test database first.
export default function setup(): void {
  prepareTestDatabase();
}
