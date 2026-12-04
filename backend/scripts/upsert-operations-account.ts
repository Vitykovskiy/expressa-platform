import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { UserRole } from "../src/auth/domain/auth.types";
import { PostgresStaffUsersRepository } from "../src/staff-users/adapters/postgres-staff-users.repository";
import {
  assertAccessChange,
  isAccountRoleNoop,
} from "../src/staff-users/domain/staff-user.policy";

export async function upsertOperationsAccount(
  pool: Pool,
  phone: string,
  role: UserRole,
  name: string | null = null,
): Promise<void> {
  const users = new PostgresStaffUsersRepository(() => pool);

  await users.run(async (repository) => {
    const { created, user } = await repository.findOrCreateForOperations(
      phone,
      role,
      name,
    );

    if (!created && isAccountRoleNoop(user, role)) {
      return;
    }

    let after = user;

    if (!created) {
      assertAccessChange(
        user,
        "operations",
        role,
        user.blocked,
        await repository.countActiveAdministrators(),
      );
      after = await repository.changeRole(user.id, role);

      await repository.revokeAccess(user.id, "staff");
    }

    await repository.writeAudit({
      actorId: user.id,
      requestId: "operations:" + randomUUID(),
      action: created ? "USER_CREATED" : "USER_ROLE_CHANGED",
      before: created ? null : user,
      after,
    });
  });
}
