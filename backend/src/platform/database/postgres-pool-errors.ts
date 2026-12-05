import type { Pool } from "pg";

export function observePostgresIdleErrors(
  pool: Pool,
  report: (event: string) => void,
): void {
  pool.on("error", () => report("postgres_pool_idle_error"));
}
