import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { getBootstrapAdministrators } from "../src/platform/config/environment";
import type { BootstrapAdministrator } from "../src/platform/config/environment.types";
import { PostgresStaffUsersTransaction } from "../src/staff-users/adapters/postgres-staff-users.repository";

async function verifyEmptyBusinessData(client: Client): Promise<void> {
  await client.query(`
    LOCK TABLE public.schema_migrations, public.service_settings, public.users,
      public.employees, public.customers, public.categories, public.products,
      public.modifier_groups, public.service_operating_settings,
      public.order_daily_counters, public.orders IN SHARE ROW EXCLUSIVE MODE
  `);
  const guard = await client.query<{ schema_only: boolean; ready: boolean }>(`
    SELECT
      (SELECT array_agg(name ORDER BY version) FROM public.schema_migrations)
        = ARRAY['0001-bootstrap.sql', '0002-close-order-intake.sql'] AS schema_only,
      EXISTS (SELECT FROM public.service_settings WHERE key = 'accepts_new_orders' AND value IS FALSE)
      AND NOT EXISTS (SELECT FROM public.customers)
      AND NOT EXISTS (SELECT FROM public.categories)
      AND NOT EXISTS (SELECT FROM public.products)
      AND NOT EXISTS (SELECT FROM public.modifier_groups)
      AND NOT EXISTS (SELECT FROM public.service_operating_settings)
      AND NOT EXISTS (SELECT FROM public.order_daily_counters)
      AND NOT EXISTS (SELECT FROM public.orders) AS ready
  `);

  if (!guard.rows[0]?.ready || !guard.rows[0].schema_only) {
    throw new Error("Expected a schema-only database with closed order intake");
  }
}

async function provisionRoster(
  client: Client,
  administrators: readonly BootstrapAdministrator[],
): Promise<void> {
  const existing = await client.query<{
    phone_e164: string;
    name: string | null;
    active: boolean | null;
  }>(`
    SELECT u.phone_e164, u.name,
      u.account_context = 'staff' AND u.blocked_at IS NULL
      AND e.role = 'administrator' AND e.access_disabled_at IS NULL AS active
    FROM public.users u LEFT JOIN public.employees e ON e.user_id = u.id
    LIMIT 3
  `);

  if (existing.rowCount !== 0) {
    const exactMatch =
      existing.rowCount === administrators.length &&
      administrators.every(({ name, phone }) =>
        existing.rows.some(
          (row) => row.active && row.name === name && row.phone_e164 === phone,
        ),
      );

    if (!exactMatch) {
      throw new Error("Existing users differ from the approved roster");
    }

    return;
  }

  const staff = new PostgresStaffUsersTransaction(client);

  for (const { name, phone } of administrators) {
    if (name === null) {
      throw new Error("Administrator name is required");
    }

    const user = await staff.create({
      name,
      phoneE164: phone,
      role: "administrator",
    });

    await staff.writeAudit({
      actorId: user.id,
      requestId: "operations:" + randomUUID(),
      action: "USER_CREATED",
      before: null,
      after: user,
    });
  }
}

async function main(): Promise<void> {
  const { NODE_ENV, DATABASE_URL, DATABASE_BINDING } = process.env;

  if (
    process.argv.length !== 2 ||
    NODE_ENV !== "production" ||
    !DATABASE_URL ||
    !DATABASE_BINDING
  ) {
    throw new Error("Production binding and environment are required");
  }

  const administrators = getBootstrapAdministrators(process.env);

  if (administrators.length !== 2) {
    throw new Error("Both named administrators must be configured");
  }

  const client = new Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL search_path TO public");
    await client.query("SET LOCAL lock_timeout TO '5s'");
    const target = await client.query<{ identity: string }>(`
      SELECT (SELECT system_identifier FROM pg_control_system()) || '/' ||
        oid || '/' || datname AS identity
      FROM pg_database WHERE datname = current_database()
    `);

    if (target.rows[0]?.identity !== DATABASE_BINDING) {
      throw new Error("Production database binding mismatch");
    }

    await verifyEmptyBusinessData(client);
    await provisionRoster(client, administrators);
    await client.query("COMMIT");
    console.log("Both production administrator accounts confirmed");
  } finally {
    // Closing an open transaction discards all writes after a failed command.
    await client.end();
  }
}

void main().catch(() => {
  // Database errors may include names or phone numbers in their details.
  console.error("Production administrator provisioning failed");
  process.exitCode = 1;
});
