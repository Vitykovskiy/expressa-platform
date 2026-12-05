import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool, type PoolClient } from "pg";
import { checkoutPostgresClient } from "../src/platform/database/postgres-client-lease";
import { observePostgresIdleErrors } from "../src/platform/database/postgres-pool-errors";
import { validateDisposableDatabaseEnvironment } from "./disposable-database-environment";

async function hasUserSchemaObjects(client: PoolClient): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_type WHERE typnamespace = 'public'::regnamespace
        AND typtype <> 'b'
      UNION ALL
      SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_operator WHERE oprnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_collation WHERE collnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_conversion WHERE connamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_opclass WHERE opcnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_opfamily WHERE opfnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_ts_config WHERE cfgnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_ts_dict WHERE dictnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_ts_parser WHERE prsnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_ts_template WHERE tmplnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_statistic_ext WHERE stxnamespace = 'public'::regnamespace
      UNION ALL
      SELECT 1 FROM pg_extension WHERE extnamespace = 'public'::regnamespace
    ) AS exists;
  `);

  return result.rows[0]?.exists ?? false;
}

export async function initializeDatabase(pool: Pool): Promise<void> {
  const lease = await checkoutPostgresClient(pool);
  const { client } = lease;
  let transactionStarted = false;
  let discardClient = false;

  try {
    lease.throwIfConnectionFailed();

    if (await hasUserSchemaObjects(client)) {
      throw new Error("Database initialization requires an empty target.");
    }

    const schema = await readFile(resolve(process.cwd(), "schema.sql"), "utf8");

    // Если ответ на BEGIN потерян, транзакция может уже быть открыта.
    discardClient = true;
    await client.query("BEGIN");
    transactionStarted = true;
    discardClient = false;

    await client.query("SET LOCAL search_path TO public");
    await client.query(
      "CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public",
    );
    await client.query(schema);
    await lease.commit();
  } catch (error) {
    if (lease.commitOutcomeUnknown) {
      throw error;
    }

    const initializationFailure = lease.connectionFailure ?? error;

    if (transactionStarted && lease.connectionFailure === undefined) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        discardClient = true;
        throw new AggregateError(
          [initializationFailure, rollbackError],
          "Database initialization rollback failed",
          { cause: initializationFailure },
        );
      }
    }

    throw initializationFailure;
  } finally {
    lease.release(discardClient);
  }
}

async function main(): Promise<void> {
  validateDisposableDatabaseEnvironment(process.env, "Database initialization");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  observePostgresIdleErrors(pool, (event) => console.error("db:init:", event));

  try {
    await initializeDatabase(pool);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : undefined;

  switch (message) {
    case "Database initialization requires a disposable local or test database":
    case "Database initialization requires an empty target.":
    case "Database initialization rollback failed":
    case "PostgreSQL rolled back instead of committing":
    case "PostgreSQL transaction commit was not acknowledged":
      console.error(message);
      break;
    default:
      console.error("Database initialization failed");
  }

  process.exitCode = 1;
});
