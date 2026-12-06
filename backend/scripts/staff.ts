import { Pool } from "pg";
import { userRoles } from "../src/auth/domain/auth.constants";
import type { UserRole } from "../src/auth/domain/auth.types";
import { validateEnvironment } from "../src/platform/config/environment";
import { observePostgresIdleErrors } from "../src/platform/database/postgres-pool-errors";
import { StaffUserError } from "../src/staff-users/domain/staff-user.policy";
import { phonePattern } from "./staff.constants";
import type { StaffCommand } from "./staff.types";
import { upsertOperationsAccount } from "./upsert-operations-account";

function exitWithUsage(): never {
  process.stderr.write(
    "Usage: npm run staff -- upsert --phone +7XXXXXXXXXX --role barista|administrator|customer\n",
  );
  process.exit(2);
}

function isUserRole(value: string): value is UserRole {
  return userRoles.some((role) => role === value);
}

function parseCommandArguments(): StaffCommand {
  const arguments_ = process.argv.slice(2);

  if (arguments_[0] !== "upsert" || arguments_.length !== 5) {
    return exitWithUsage();
  }

  let phone: string | undefined;
  let role: UserRole | undefined;

  for (let index = 1; index < arguments_.length; index += 2) {
    const name = arguments_[index];
    const value = arguments_[index + 1];

    if (name === undefined || value === undefined || value.startsWith("--")) {
      return exitWithUsage();
    }

    if (name === "--phone" && phone === undefined) {
      phone = value;
      continue;
    }

    if (name === "--role" && role === undefined && isUserRole(value)) {
      role = value;
      continue;
    }

    return exitWithUsage();
  }

  if (phone === undefined || role === undefined || !phonePattern.test(phone)) {
    return exitWithUsage();
  }

  return { phone, role };
}

async function main(): Promise<void> {
  validateEnvironment(process.env);
  const { phone, role } = parseCommandArguments();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  observePostgresIdleErrors(pool, (event) => console.error("staff:", event));

  try {
    await upsertOperationsAccount(pool, phone, role);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  if (error instanceof StaffUserError) {
    console.error("Staff update failed:", error.code);
  } else {
    console.error("Staff update failed");
  }

  process.exitCode = 1;
});
