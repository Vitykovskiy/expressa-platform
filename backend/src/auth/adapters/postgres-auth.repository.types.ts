import type { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";

export type DatabaseRow = Record<string, unknown>;

export type AuthClientLease = Awaited<
  ReturnType<typeof checkoutPostgresClient>
>;
