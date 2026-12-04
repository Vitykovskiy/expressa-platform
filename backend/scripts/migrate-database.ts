import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import type { AppliedMigration, MigrationMode } from "./migrate-database.types";
import {
  getBootstrapAdministrators,
  validatePersistentDeliveryEnvironment,
} from "../src/platform/config/environment";

async function loadRevisions() {
  const directory = join(process.cwd(), "migrations");
  const names = (await readdir(directory)).sort();

  if (!names.length || names[0] !== "0001-bootstrap.sql") {
    throw new Error("Missing database baseline");
  }

  return Promise.all(
    names.map(async (name, index) => {
      const version = index + 1;
      const prefix = version.toString().padStart(4, "0");

      if (
        !name.startsWith(prefix + "-") ||
        !/^\d{4}-[a-z0-9-]+\.sql$/.test(name)
      ) {
        throw new Error("Invalid migration sequence");
      }

      const sql = await readFile(join(directory, name), "utf8");

      return {
        version,
        name,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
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
    throw new Error("Database binding mismatch");
  }

  if (mode === "inspect" && !database.versioned) {
    return [];
  }

  if (mode !== "inspect" && (mode === "deploy") !== database.versioned) {
    throw new Error("Database predecessor does not match deployment mode");
  }

  if (!database.versioned) {
    // Поставка сверила схему привязанной базы с независимым эталоном при закрытой записи.
    if (process.env.ATTESTED_DATABASE !== database.identity) {
      throw new Error("Missing predecessor schema attestation");
    }

    await client.query(await readFile("migration-ledger.sql", "utf8"));
  }

  const history = await client.query<AppliedMigration>(
    "SELECT version, name, checksum FROM public.schema_migrations ORDER BY version",
  );

  if (database.versioned && !history.rows.length) {
    throw new Error("Empty migration history");
  }

  return history.rows;
}

async function migrate(client: Client): Promise<void> {
  const mode = process.argv[2];

  if (
    mode !== "deploy" &&
    mode !== "adopt" &&
    mode !== "provision" &&
    mode !== "inspect"
  ) {
    throw new Error("Expected inspect, deploy, adopt or provision");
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
      throw new Error("Incompatible migration history");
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
      throw new Error("Invalid reference revision");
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

  console.log("Database revision", limit);
}

async function main(): Promise<void> {
  validatePersistentDeliveryEnvironment(process.env);
  const client = new Client({ connectionString: process.env.DATABASE_URL });

  await client.connect();
  try {
    await client.query("BEGIN");
    await migrate(client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

void main().catch((error: unknown) => {
  // Детали ошибки PostgreSQL могут содержать персональные данные.
  let diagnostic = "unknown error";

  if (error && typeof error === "object" && "code" in error) {
    diagnostic = String(error.code);
  } else if (error instanceof Error) {
    diagnostic = error.message;
  }

  console.error("Database migration failed:", diagnostic);
  process.exitCode = 1;
});
