import type { Pool, PoolClient } from "pg";
import { checkoutPostgresClient } from "./postgres-client-lease";

export async function runPostgresTransaction<Result>(
  pool: Pool,
  operation: (
    client: PoolClient,
    checkConnection: () => void,
  ) => Promise<Result>,
  mode: "write" | "read-only" = "write",
): Promise<Result> {
  const lease = await checkoutPostgresClient(pool);
  const { client } = lease;
  // Без подтверждения BEGIN нельзя вернуть соединение в пул.
  let discard = true;

  try {
    lease.throwIfConnectionFailed();
    await client.query(
      mode === "read-only"
        ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
        : "BEGIN",
    );
    discard = false;
    lease.throwIfConnectionFailed();
    const result = await operation(client, () =>
      lease.throwIfConnectionFailed(),
    );

    await lease.commit();

    return result;
  } catch (error) {
    if (lease.commitOutcomeUnknown) {
      throw error;
    }

    const connectionFailure = lease.connectionFailure;

    if (connectionFailure !== undefined && connectionFailure !== error) {
      throw new AggregateError(
        [error, connectionFailure],
        "PostgreSQL transaction lost its connection",
        { cause: connectionFailure },
      );
    }

    if (!discard && connectionFailure === undefined) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        discard = true;
        throw new AggregateError(
          [error, rollbackError],
          "PostgreSQL transaction rollback failed",
          { cause: error },
        );
      }
    }

    throw error;
  } finally {
    lease.release(discard);
  }
}
