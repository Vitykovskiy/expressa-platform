import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { imageSeedRevision } from "./seed-images.constants";
import { readSeedImages } from "./seed-images";
import type {
  AppliedMigration,
  MigrationMode,
  MigrationRevision,
} from "./migrate-database.types";
import {
  getBootstrapAdministrators,
  validatePersistentDeliveryEnvironment,
} from "../src/platform/config/environment";
import { isDefiniteCommitRejection } from "../src/platform/database/postgres-client-lease";

class MigrationCommandError extends Error {}

const schemaOnlyRevisionName = "0002-close-order-intake.sql";
const schemaOnlyCanonicalPair = [
  {
    name: "0001-bootstrap.sql",
    checksum:
      "b986282109367ae8c94e9c26587ec5d91b54d6beb83c52e71f0b0110d319519b",
  },
  {
    name: "0002-common-seed.sql",
    checksum:
      "bebcb1bf325ea67b397f82f0d986666f221a0f6acbf69e7f50b753c43277143e",
  },
];

async function readRevision(
  directory: string,
  name: string,
  version: number,
): Promise<MigrationRevision> {
  const bytes = await readFile(join(directory, name));
  // SQL должен декодироваться без подмены байтов или удаления BOM.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

  return {
    version,
    name,
    sql: decoder.decode(bytes),
    checksum: createHash("sha256").update(bytes).digest("hex"),
  };
}

function sameRevision(
  stored: Pick<AppliedMigration, "name" | "checksum">,
  expected: Pick<AppliedMigration, "name" | "checksum">,
): boolean {
  return stored.name === expected.name && stored.checksum === expected.checksum;
}

async function loadRevisions() {
  const directory = join(process.cwd(), "migrations");
  const names = (await readdir(directory)).sort();

  if (!names.length || names[0] !== "0001-bootstrap.sql") {
    throw new MigrationCommandError("Missing database baseline");
  }

  return Promise.all(
    names.map((name, index) => {
      const version = index + 1;
      const prefix = version.toString().padStart(4, "0");

      if (
        !name.startsWith(prefix + "-") ||
        !/^\d{4}-[a-z0-9-]+\.sql$/.test(name)
      ) {
        throw new MigrationCommandError("Invalid migration sequence");
      }

      return readRevision(directory, name, version);
    }),
  );
}

async function requireEmptySchemaTarget(client: Client): Promise<void> {
  const result = await client.query<{ clean: boolean }>(`
    SELECT current_setting('server_version_num')::integer BETWEEN 160000 AND 169999
      AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema')
                       AND nspname !~ '^pg_')
      AND NOT EXISTS (
        -- FirstNormalObjectId also catches user relations in system schemas.
        SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace OR oid >= 16384
        UNION ALL SELECT FROM pg_type WHERE typnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_proc WHERE pronamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_operator WHERE oprnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_collation WHERE collnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_conversion WHERE connamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_opclass WHERE opcnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_opfamily WHERE opfnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_ts_config WHERE cfgnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_ts_dict WHERE dictnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_ts_parser WHERE prsnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_ts_template WHERE tmplnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_statistic_ext WHERE stxnamespace = 'public'::regnamespace
        UNION ALL SELECT FROM pg_extension WHERE extname <> 'plpgsql' OR extnamespace <> 'pg_catalog'::regnamespace
        UNION ALL SELECT FROM pg_largeobject_metadata
        UNION ALL SELECT FROM pg_event_trigger
        UNION ALL SELECT FROM pg_foreign_data_wrapper
        UNION ALL SELECT FROM pg_foreign_server
        UNION ALL SELECT FROM pg_publication
        UNION ALL SELECT FROM pg_subscription WHERE subdbid = (SELECT oid FROM pg_database WHERE datname = current_database())
        UNION ALL SELECT FROM pg_default_acl
        UNION ALL SELECT FROM pg_prepared_xacts WHERE database = current_database()
      ) AS clean
  `);

  if (result.rows[0]?.clean !== true) {
    throw new MigrationCommandError(
      "Schema provisioning requires an empty PostgreSQL 16 database",
    );
  }
}

async function prepareTarget(
  client: Client,
  mode: MigrationMode,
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
    if (mode === "provision-schema") {
      await requireEmptySchemaTarget(client);
    } else if (process.env.ATTESTED_DATABASE !== database.identity) {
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

function getMode(): MigrationMode {
  const mode = process.argv[2];

  if (
    mode !== "deploy" &&
    mode !== "adopt" &&
    mode !== "provision" &&
    mode !== "inspect" &&
    mode !== "provision-schema"
  ) {
    throw new MigrationCommandError(
      "Expected inspect, deploy, adopt, provision or provision-schema",
    );
  }

  return mode;
}

async function migrate(
  client: Client,
  mode: MigrationMode,
): Promise<number | undefined> {
  const revisions = await loadRevisions();

  if (
    mode === "provision-schema" &&
    (process.argv[3] !== undefined ||
      !schemaOnlyCanonicalPair.every(
        (revision, index) =>
          revisions[index] !== undefined &&
          sameRevision(revision, revisions[index]),
      ))
  ) {
    throw new MigrationCommandError(
      "Schema provisioning migration set requires review",
    );
  }

  const history = await prepareTarget(client, mode);
  const schemaOnlyHistory = history[1]?.name === schemaOnlyRevisionName;
  // Production reference databases replay the same branch as the live ledger.
  const productionSchemaReference =
    process.env.NODE_ENV === "production" &&
    mode === "provision" &&
    client.database === "expressa_schema_reference" &&
    process.argv[3] !== undefined;

  if (
    mode === "provision-schema" ||
    schemaOnlyHistory ||
    productionSchemaReference
  ) {
    if (process.env.NODE_ENV !== "production") {
      throw new MigrationCommandError(
        "Schema-only migration history is production-only",
      );
    }

    revisions[1] = await readRevision("schema-only", schemaOnlyRevisionName, 2);
  }

  for (const [index, row] of history.entries()) {
    const revision = revisions[index];

    if (
      !revision ||
      row.version !== revision.version ||
      !sameRevision(row, revision)
    ) {
      throw new MigrationCommandError("Incompatible migration history");
    }
  }

  if (mode === "inspect") {
    return;
  }

  let limit =
    mode === "provision-schema"
      ? schemaOnlyCanonicalPair.length
      : revisions.length;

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

  if (mode !== "provision-schema") {
    await configureMigration(client, mode);
  }

  for (const revision of revisions.slice(history.length, limit)) {
    if (mode === "provision-schema") {
      await client.query(revision.sql);
    } else {
      const closesReferenceOrderIntake =
        productionSchemaReference &&
        revision.version === 2 &&
        revision.name === schemaOnlyRevisionName;

      await migratePreservingData(
        client,
        revision,
        mode,
        closesReferenceOrderIntake,
      );
    }

    await client.query(
      "INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)",
      [revision.version, revision.name, revision.checksum],
    );
  }

  return limit;
}

async function configureMigration(
  client: Client,
  mode: MigrationMode,
): Promise<void> {
  await client.query(
    `SELECT set_config('expressa.origin', $1, true), set_config('expressa.roster', $2, true),
            set_config('expressa.incumbent_ids', $3, true), set_config('expressa.new_admin_slots', $4, true),
            set_config('expressa.target', $5, true)`,
    [
      mode === "adopt" ? process.env.NODE_ENV : mode,
      JSON.stringify(getBootstrapAdministrators(process.env)),
      process.env.ADOPTION_STAFF_IDS ?? "",
      process.env.ADOPTION_NEW_ADMIN_SLOTS ?? "",
      process.env.NODE_ENV,
    ],
  );
  await client.query(await readFile("migration-preservation.sql", "utf8"));
}

async function migratePreservingData(
  client: Client,
  revision: MigrationRevision,
  mode: MigrationMode,
  closesReferenceOrderIntake: boolean,
): Promise<void> {
  await client.query("SELECT pg_temp.capture_records()");
  if (revision.name === imageSeedRevision) {
    if (process.env.NODE_ENV === "development") {
      await client.query(revision.sql, await readSeedImages());
    }
  } else if (!(revision.version === 1 && mode === "adopt")) {
    await client.query(revision.sql);
  }

  if (closesReferenceOrderIntake) {
    await client.query(`
      UPDATE pg_temp.before_service_settings
      SET value = false
      WHERE key = 'accepts_new_orders' AND value IS TRUE
    `);
  }

  await client.query("SELECT pg_temp.confirm_records()");
}

async function main(): Promise<void> {
  const mode = getMode();

  try {
    if (mode === "provision-schema") {
      if (
        process.env.NODE_ENV !== "production" ||
        !process.env.DATABASE_URL ||
        !process.env.DATABASE_BINDING
      ) {
        throw new Error(
          "Schema provisioning requires production and an explicit database binding and URL",
        );
      }
    } else {
      validatePersistentDeliveryEnvironment(process.env);
    }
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

    revision = await migrate(client, mode);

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
