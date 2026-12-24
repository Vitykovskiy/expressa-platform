import type { Pool, PoolClient } from "pg";
import { runPostgresTransaction } from "../../platform/database/postgres-transaction";
import {
  catalogAdvisoryLockKey,
  catalogCommandAdvisoryLockSql,
  publicMenuAdvisoryLockSql,
} from "./catalog-advisory-lock.constants";

export function readCatalogSnapshot<Result>(
  pool: Pool,
  readRows: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runPostgresTransaction(pool, readRows, "read-only");
}

export function withSharedCatalogTransaction<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runPostgresTransaction(pool, async (client) => {
    await client.query(publicMenuAdvisoryLockSql, [catalogAdvisoryLockKey]);

    return operation(client);
  });
}

export function withExclusiveCatalogTransaction<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return runPostgresTransaction(pool, async (client) => {
    await client.query(catalogCommandAdvisoryLockSql, [catalogAdvisoryLockKey]);

    return operation(client);
  });
}
