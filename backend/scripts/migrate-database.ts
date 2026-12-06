import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import type { AppliedMigration, MigrationMode } from "./migrate-database.types";
import {
  getBootstrapAdministrators,
  validatePersistentDeliveryEnvironment,
} from "../src/platform/config/environment";
import { isDefiniteCommitRejection } from "../src/platform/database/postgres-client-lease";

class MigrationCommandError extends Error {}

async function loadRevisions() {
  const directory = join(process.cwd(), "migrations");
  const names = (await readdir(directory)).sort();

  if (!names.length || names[0] !== "0001-bootstrap.sql") {
    throw new MigrationCommandError("Missing database baseline");
  }

  // SQL должен декодироваться без подмены байтов или удаления BOM.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

  return Promise.all(
    names.map(async (name, index) => {
      const version = index + 1;
      const prefix = version.toString().padStart(4, "0");

      if (
        !name.startsWith(prefix + "-") ||
        !/^\d{4}-[a-z0-9-]+\.sql$/.test(name)
      ) {
        throw new MigrationCommandError("Invalid migration sequence");
      }

      const bytes = await readFile(join(directory, name));

      return {
        version,
        name,
        sql: decoder.decode(bytes),
        checksum: createHash("sha256").update(bytes).digest("hex"),
      };
    }),
  );
}

async function prepareTarget(
  client: Client,
  mode: MigrationMode | "inspect",
): Promise<AppliedMigration[]> {
  await client.query("SELECT pg_advisory_xact_lock(7249002)");
  await client.query("SET LOCAL search_path TO public");
  const target = await client.query<{ identity: string; versioned: boolean }>(
    `SELECT (SELECT system_identifier FROM pg_control_system()) || '/' || oid || '/' || datname AS identity,
            to_regclass('public.schema_migrations') IS NOT NULL AS versioned
     FROM pg_database WHERE datname = current_database()`,
  );
  const database = target.rows[0];

  if (!database || database.identity !== process.env.DATABASE_BINDING) {
    throw new MigrationCommandError("Database binding mismatch");
  }

  if (mode === "inspect" && !database.versioned) {
    return [];
  }

  if (mode !== "inspect" && (mode === "deploy") !== database.versioned) {
    throw new MigrationCommandError(
      "Database predecessor does not match deployment mode",
    );
  }

  if (!database.versioned) {
    // Поставка сверила схему привязанной базы с независимым эталоном при закрытой записи.
    if (process.env.ATTESTED_DATABASE !== database.identity) {
      throw new MigrationCommandError("Missing predecessor schema attestation");
    }

    await client.query(await readFile("migration-ledger.sql", "utf8"));
  }

  const history = await client.query<AppliedMigration>(
    "SELECT version, name, checksum FROM public.schema_migrations ORDER BY version",
  );

  if (database.versioned && !history.rows.length) {
    throw new MigrationCommandError("Empty migration history");
  }

  return history.rows;
}

async function migrate(client: Client): Promise<number | undefined> {
  const mode = process.argv[2];

  if (
    mode !== "deploy" &&
    mode !== "adopt" &&
    mode !== "provision" &&
    mode !== "inspect"
  ) {
    throw new MigrationCommandError(
      "Expected inspect, deploy, adopt or provision",
    );
  }

  const revisions = await loadRevisions();
  const history = await prepareTarget(client, mode);

  for (const [index, row] of history.entries()) {
    const revision = revisions[index];

    if (
      !revision ||
      row.version !== revision.version ||
      row.name !== revision.name ||
      row.checksum !== revision.checksum
    ) {
      throw new MigrationCommandError("Incompatible migration history");
    }
  }

  if (mode === "inspect") {
    return;
  }

  let limit = revisions.length;

  if (process.argv[3] !== undefined) {
    limit = Number(process.argv[3]);
    if (
      mode !== "provision" ||
      client.database !== "expressa_schema_reference" ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > revisions.length
    ) {
      throw new MigrationCommandError("Invalid reference revision");
    }
  }

  await client.query(
    `SELECT set_config('expressa.origin', $1, true), set_config('expressa.roster', $2, true),
            set_config('expressa.incumbent_ids', $3, true), set_config('expressa.new_admin_slots', $4, true)`,
    [
      mode === "adopt" ? process.env.NODE_ENV : mode,
      JSON.stringify(getBootstrapAdministrators(process.env)),
      process.env.ADOPTION_STAFF_IDS ?? "",
      process.env.ADOPTION_NEW_ADMIN_SLOTS ?? "",
    ],
  );
  await client.query(await readFile("migration-preservation.sql", "utf8"));
  for (const revision of revisions.slice(history.length, limit)) {
    await client.query("SELECT pg_temp.capture_records()");
    if (!(revision.version === 1 && mode === "adopt")) {
      await client.query(revision.sql);
    }

    await client.query("SELECT pg_temp.confirm_records()");
    await client.query(
      "INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)",
      [revision.version, revision.name, revision.checksum],
    );
  }

  return limit;
}

async function main(): Promise<void> {
  try {
    validatePersistentDeliveryEnvironment(process.env);
  } catch (error) {
    throw new MigrationCommandError("Invalid persistent delivery environment", {
      cause: error,
    });
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  let connectionFailure: Error | undefined;
  let cleanupFailure: { cause: unknown } | undefined;
  let transactionStarted = false;
  let commitPending = false;
  let revision: number | undefined;

  // Драйвер сообщает о разрыве соединения до отклонения ожидающего запроса.
  client.on("error", (error: Error) => {
    connectionFailure ??= error;
  });

  try {
    await client.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    revision = await migrate(client);

    if (connectionFailure !== undefined) {
      throw connectionFailure;
    }

    commitPending = true;
    const commit = await client.query("COMMIT");

    if (commit.command === "ROLLBACK") {
      transactionStarted = false;
      commitPending = false;
    }

    if (commit.command !== "COMMIT") {
      throw new MigrationCommandError("Database did not acknowledge COMMIT");
    }
  } catch (error) {
    const lostConnection = connectionFailure;

    if (
      commitPending &&
      (lostConnection !== undefined || !isDefiniteCommitRejection(error))
    ) {
      throw new MigrationCommandError(
        "COMMIT was not acknowledged; reconcile the migration ledger",
        { cause: lostConnection ?? error },
      );
    }

    if (transactionStarted && lostConnection === undefined) {
      // Закрытие соединения завершает транзакцию, если явный откат не удался.
      await client.query("ROLLBACK").catch(() => undefined);
    }

    if (lostConnection !== undefined) {
      throw new MigrationCommandError("Database connection lost", {
        cause: lostConnection,
      });
    }

    throw error;
  } finally {
    try {
      await client.end();
    } catch (error) {
      cleanupFailure = { cause: error };
    }
  }

  if (cleanupFailure !== undefined) {
    throw new MigrationCommandError(
      "Database connection cleanup failed after acknowledged COMMIT",
      cleanupFailure,
    );
  }

  if (revision !== undefined) {
    console.log("Database revision", revision);
  }
}

function safeErrorCode(error: unknown): string | undefined {
  if (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string" &&
    /^[A-Z0-9_]{1,40}$/.test(error.code)
  ) {
    return error.code;
  }

  return undefined;
}

void main().catch((error: unknown) => {
  // Ошибки драйвера могут содержать SQL и персональные данные.
  if (error instanceof MigrationCommandError) {
    const code = safeErrorCode(error.cause);

    console.error(
      "Database migration failed:",
      code === undefined ? error.message : `${error.message} (${code})`,
    );
  } else {
    console.error(
      "Database migration failed:",
      safeErrorCode(error) ?? "unknown error",
    );
  }

  process.exitCode = 1;
});
