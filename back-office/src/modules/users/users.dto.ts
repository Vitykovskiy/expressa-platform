import { isApiTimestamp } from "../../shared/api/timestamp";
import {
  CUSTOMER_ORDER_STATUS,
  USER_ID_PATTERN,
  USER_PHONE_PATTERN,
} from "./users.constants";
import type {
  EmployeeDto,
  CustomerDto,
  CustomerDetailsDto,
  CustomerBlockEvent,
  CustomerBlockCommand,
  CustomerOrder,
  CustomerOrderItem,
  CustomerOrderPage,
  CustomerOrderStage,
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

export function parseCustomerDetails(
  value: unknown,
  customerId: string,
): CustomerDetailsDto | null {
  if (
    !isCustomerDto(value) ||
    value.id !== customerId ||
    !("blockReason" in value) ||
    !isNullableText(value.blockReason) ||
    (!value.blocked && value.blockReason !== null) ||
    !("history" in value) ||
    !Array.isArray(value.history) ||
    !value.history.every(isCustomerBlockEvent)
  ) {
    return null;
  }

  return { ...value, blockReason: value.blockReason, history: value.history };
}

function isCustomerBlockEvent(value: unknown): value is CustomerBlockEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "action" in value &&
    (value.action === "blocked" || value.action === "unblocked") &&
    "occurredAt" in value &&
    isApiTimestamp(value.occurredAt) &&
    "actorName" in value &&
    isNullableText(value.actorName) &&
    "actorPhoneE164" in value &&
    typeof value.actorPhoneE164 === "string" &&
    USER_PHONE_PATTERN.test(value.actorPhoneE164) &&
    "reason" in value &&
    isNullableText(value.reason) &&
    (value.action === "blocked" || value.reason === null) &&
    "currentBlock" in value &&
    typeof value.currentBlock === "boolean" &&
    (!value.currentBlock || value.action === "blocked")
  );
}

export function parseCustomerOrderPage(
  value: unknown,
): CustomerOrderPage | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("orders" in value) ||
    !Array.isArray(value.orders) ||
    !("nextCursor" in value) ||
    !isNullableText(value.nextCursor)
  ) {
    return null;
  }

  const orders: readonly unknown[] = value.orders;

  return orders.every(isCustomerOrder) &&
    new Set(orders.map(({ id }) => id)).size === orders.length
    ? { orders, nextCursor: value.nextCursor }
    : null;
}

function isCustomerOrder(value: unknown): value is CustomerOrder {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    USER_ID_PATTERN.test(value.id) &&
    "number" in value &&
    typeof value.number === "string" &&
    /^\d{8}-\d{3,}$/.test(value.number) &&
    "createdAt" in value &&
    isApiTimestamp(value.createdAt) &&
    "stage" in value &&
    isCustomerOrderStage(value.stage) &&
    "total" in value &&
    isWholeAmount(value.total) &&
    "rejected" in value &&
    typeof value.rejected === "boolean" &&
    "items" in value &&
    Array.isArray(value.items) &&
    value.items.every(isCustomerOrderItem)
  );
}

function isCustomerOrderItem(value: unknown): value is CustomerOrderItem {
  return (
    typeof value === "object" &&
    value !== null &&
    "productName" in value &&
    typeof value.productName === "string" &&
    value.productName.trim() !== "" &&
    "quantity" in value &&
    isWholeAmount(value.quantity) &&
    value.quantity > 0 &&
    "lineTotal" in value &&
    isWholeAmount(value.lineTotal)
  );
}

function isCustomerOrderStage(value: unknown): value is CustomerOrderStage {
  return (
    typeof value === "string" && Object.hasOwn(CUSTOMER_ORDER_STATUS, value)
  );
}

function isWholeAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isNullableText(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value.trim() !== "");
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
