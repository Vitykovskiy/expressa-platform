import type { RegisteredAuthUser } from "../application/auth-repository.types";
import type { Pool } from "pg";
import { runPostgresTransaction } from "../../platform/database/postgres-transaction";
import type {
  CustomerRegistrationCommand,
  CustomerRegistrationRepository,
} from "../application/customer-registration.repository.types";
import { AccessDeniedError } from "../domain/auth.errors";
import {
  CustomerRegistrationForbiddenError,
  CustomerRegistrationNameConflictError,
  CustomerRegistrationUnavailableError,
} from "../domain/customer-registration.errors";
import type { CustomerRegistrationRow } from "./postgres-customer-registration.repository.types";
import {
  accountMembershipColumns,
  accountMembershipJoins,
} from "./account-membership.constants";
import { readRegisteredUser, readAuthContext } from "./account-membership";

export class PostgresCustomerRegistrationRepository implements CustomerRegistrationRepository {
  constructor(private readonly getPool: () => Pool) {}

  async saveName(
    command: CustomerRegistrationCommand,
    operation: "register" | "rename",
  ): Promise<RegisteredAuthUser> {
    try {
      return await runPostgresTransaction(this.getPool(), async (client) => {
        // Блокировка аккаунта упорядочивает параллельные регистрации и изменения клиентского доступа.
        const account = await client.query<CustomerRegistrationRow>(
          "SELECT id, name, account_context, blocked_at FROM users WHERE id = $1 FOR UPDATE",
          [command.userId],
        );
        const row = account.rows[0];

        if (
          row === undefined ||
          (readAuthContext(row.account_context) === "staff" &&
            row.blocked_at !== null)
        ) {
          throw new AccessDeniedError();
        }

        const customers = await client.query<CustomerRegistrationRow>(
          "SELECT user_id FROM customers WHERE user_id = $1 FOR UPDATE",
          [command.userId],
        );
        const session = await client.query<CustomerRegistrationRow>(
          `SELECT context, expires_at FROM sessions WHERE id = $1 AND user_id = $2
         AND revoked_at IS NULL FOR UPDATE`,
          [command.sessionId, command.userId],
        );

        if (session.rows[0] === undefined) {
          throw new AccessDeniedError();
        }

        // Время запроса устаревает при ожидании блокировок; читаем текущее время после блокировки сессии.
        const clock = await client.query<CustomerRegistrationRow>(
          "SELECT clock_timestamp() AS now",
        );
        const now = clock.rows[0]?.now;
        const expiresAt = session.rows[0].expires_at;

        if (
          !(now instanceof Date) ||
          Number.isNaN(now.getTime()) ||
          !(expiresAt instanceof Date) ||
          Number.isNaN(expiresAt.getTime())
        ) {
          throw new Error("Invalid registration authorization timestamps.");
        }

        if (expiresAt <= now) {
          throw new AccessDeniedError();
        }

        if (
          readAuthContext(session.rows[0].context) !== "customer" ||
          readAuthContext(row.account_context) !== "customer"
        ) {
          throw new CustomerRegistrationForbiddenError();
        }

        const registered = customers.rows.length !== 0;

        if (operation === "rename" && !registered) {
          throw new CustomerRegistrationForbiddenError();
        }

        if (!registered && row.name !== null && row.name !== command.name) {
          throw new CustomerRegistrationNameConflictError();
        }

        // Повтор регистрации, в том числе с другой вкладки, не отменяет смену имени.
        if (
          (!registered || operation === "rename") &&
          row.name !== command.name
        ) {
          await client.query(
            "UPDATE users SET name = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [command.userId, command.name],
          );
        }

        if (!registered) {
          await client.query("INSERT INTO customers(user_id) VALUES ($1)", [
            command.userId,
          ]);
        }

        const profile = await client.query<CustomerRegistrationRow>(
          `SELECT users.id, users.phone_e164, users.name, 'customer' AS context, ${accountMembershipColumns}
         FROM users ${accountMembershipJoins} WHERE users.id = $1`,
          [command.userId],
        );

        if (profile.rows[0] === undefined) {
          throw new Error("Missing registered account.");
        }

        return readRegisteredUser(profile.rows[0]);
      });
    } catch (error) {
      if (
        error instanceof AccessDeniedError ||
        error instanceof CustomerRegistrationForbiddenError ||
        error instanceof CustomerRegistrationNameConflictError
      ) {
        throw error;
      }

      throw new CustomerRegistrationUnavailableError(error);
    }
  }
}
