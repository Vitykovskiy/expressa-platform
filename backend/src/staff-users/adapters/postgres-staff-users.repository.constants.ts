import { accountMembershipColumns } from "../../auth/adapters/account-membership.constants";

export const staffUserColumns = `users.id, users.name, users.phone_e164, users.account_context,
  (users.blocked_at IS NOT NULL) AS blocked, users.created_at, users.updated_at,
  ${accountMembershipColumns}`;

export const employeeColumns = `users.id, users.name, users.phone_e164,
  employees.role, (employees.access_disabled_at IS NULL) AS access_enabled,
  (users.blocked_at IS NOT NULL) AS account_blocked, employees.created_at, employees.updated_at`;

export const customerColumns = `users.id, users.name, users.phone_e164,
  customers.registered_at, (users.blocked_at IS NOT NULL) AS blocked`;
