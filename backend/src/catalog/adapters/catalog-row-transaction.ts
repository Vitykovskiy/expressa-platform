import type { Pool, PoolClient } from "pg";
import { checkoutPostgresClient } from "../../platform/database/postgres-client-lease";
import {
  catalogAdvisoryLockKey,
  catalogCommandAdvisoryLockSql,
  publicMenuAdvisoryLockSql,
} from "./catalog-advisory-lock.constants";

export function readCatalogSnapshot<Result>(
  pool: Pool,
  readRows: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runCatalogRowTransaction(
    pool,
    "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
    readRows,
  );
}

export function withSharedCatalogTransaction<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runCatalogRowTransaction(pool, "BEGIN", async (client) => {
    await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);

    return operation(client);
  });
}

export function withExclusiveCatalogTransaction<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runCatalogRowTransaction(pool, "BEGIN", async (client) => {
    await client.query(catalogCommandAdvisoryLockSql, [catalogAdvisoryLockKey]);

    return operation(client);
  });
}

async function runCatalogRowTransaction<Result>(
  pool: Pool,
  beginStatement: string,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  const lease = await checkoutPostgresClient(pool);
  const { client } = lease;
  let destroyClient = false;

  try {
    lease.throwIfConnectionFailed();
    await client.query(beginStatement);
    lease.throwIfConnectionFailed();
    const result = await operation(client);

    await lease.commit();

    return result;
  } catch (error) {
    if (lease.commitOutcomeUnknown) {
      throw error;
    }

    const connectionFailure = lease.connectionFailure;

    if (connectionFailure !== undefined) {
      if (error !== connectionFailure) {
        throw new AggregateError(
          [connectionFailure, error],
          "Catalog transaction lost its connection",
          { cause: connectionFailure },
        );
      }

      throw connectionFailure;
    }

    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      destroyClient = true;
      throw new AggregateError(
        [error, rollbackError],
        "Catalog transaction rollback failed",
        { cause: error },
      );
    }

    throw error;
  } finally {
    lease.release(destroyClient);
  }
}
