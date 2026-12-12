import { isApiTimestamp } from "../../shared/api/timestamp";
import { USER_ID_PATTERN, USER_PHONE_PATTERN } from "./users.constants";
import type {
  EmployeeDto,
  CustomerDto,
  CustomerBlockCommand,
} from "./users.types";

function hasUserIdentity(
  value: unknown,
): value is Pick<EmployeeDto, "id" | "phoneE164"> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "id" in value &&
    typeof value.id === "string" &&
    USER_ID_PATTERN.test(value.id) &&
    "phoneE164" in value &&
    typeof value.phoneE164 === "string" &&
    USER_PHONE_PATTERN.test(value.phoneE164)
  );
}

export function isEmployeeDto(value: unknown): value is EmployeeDto {
  if (!hasUserIdentity(value)) {
    return false;
  }

  if (
    !("name" in value) ||
    !(
      value.name === null ||
      (typeof value.name === "string" && value.name.trim() !== "")
    )
  ) {
    return false;
  }

  if (
    !("role" in value) ||
    !(value.role === "barista" || value.role === "administrator")
  ) {
    return false;
  }

  if (
    !("accessEnabled" in value) ||
    typeof value.accessEnabled !== "boolean" ||
    !("accountBlocked" in value) ||
    typeof value.accountBlocked !== "boolean"
  ) {
    return false;
  }

  return (
    "createdAt" in value &&
    isApiTimestamp(value.createdAt) &&
    "updatedAt" in value &&
    isApiTimestamp(value.updatedAt)
  );
}

function isCustomerDto(row: unknown): row is CustomerDto {
  return (
    hasUserIdentity(row) &&
    "name" in row &&
    typeof row.name === "string" &&
    row.name.trim() !== "" &&
    "blocked" in row &&
    typeof row.blocked === "boolean" &&
    "registeredAt" in row &&
    isApiTimestamp(row.registeredAt)
  );
}

export function confirmsCustomerBlock(
  value: unknown,
  command: CustomerBlockCommand,
): boolean {
  return (
    hasUserIdentity(value) &&
    value.id === command.id &&
    "blocked" in value &&
    value.blocked === command.blocked &&
    "employee" in value &&
    value.employee === null &&
    "customer" in value &&
    typeof value.customer === "object" &&
    value.customer !== null &&
    "registeredAt" in value.customer &&
    isApiTimestamp(value.customer.registeredAt)
  );
}

export function parseEmployees(value: unknown): readonly EmployeeDto[] | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("employees" in value) ||
    !Array.isArray(value.employees)
  ) {
    return null;
  }

  const rows: readonly unknown[] = value.employees;

  return areUniqueRows(rows, isEmployeeDto) ? rows : null;
}

export function parseCustomers(value: unknown): readonly CustomerDto[] | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("customers" in value) ||
    !Array.isArray(value.customers)
  ) {
    return null;
  }

  const rows: readonly unknown[] = value.customers;

  return areUniqueRows(rows, isCustomerDto) ? rows : null;
}

function areUniqueRows<Row extends { readonly id: string }>(
  rows: readonly unknown[],
  isRow: (value: unknown) => value is Row,
): rows is readonly Row[] {
  const ids = new Set<string>();

  for (const row of rows) {
    if (!isRow(row) || ids.has(row.id)) {
      return false;
    }

    ids.add(row.id);
  }

  return true;
}
