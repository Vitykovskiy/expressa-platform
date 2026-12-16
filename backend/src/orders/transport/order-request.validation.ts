import { HttpException, HttpStatus } from "@nestjs/common";
import type { CustomerOrdersCursor } from "../application/order-lifecycle.types";

export function isOrderUuid(value: unknown): value is string {
  return typeof value === "string" && matchesOrderUuid(value);
}

export function assertBackofficeOrderId(value: string): void {
  if (!matchesOrderUuid(value)) {
    throwBackofficeOrderValidationError();
  }
}

export function throwBackofficeOrderValidationError(): never {
  throw new HttpException(
    {
      code: "VALIDATION_ERROR",
      message: "Параметры запроса недопустимы.",
      details: null,
    },
    HttpStatus.BAD_REQUEST,
  );
}

export function isOrderRequestObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isCanonicalTimestamp(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) {
    return false;
  }

  const parsed = Date.parse(value);

  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

export function readCustomerOrdersCursor(
  value: unknown,
): CustomerOrdersCursor | null {
  if (value === undefined) {
    return null;
  }

  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(value)) {
    throwInvalidCursor();
  }

  let decoded: unknown;

  try {
    decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    throwInvalidCursor();
  }

  if (
    !isOrderRequestObject(decoded) ||
    !isOrderUuid(decoded.id) ||
    typeof decoded.createdAt !== "string" ||
    decoded.createdAt.startsWith("0000-") ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(decoded.createdAt) ||
    !isCanonicalTimestamp(decoded.createdAt.slice(0, -4) + "Z")
  ) {
    throwInvalidCursor();
  }

  return { id: decoded.id, createdAt: decoded.createdAt };
}

export function encodeCustomerOrdersCursor(
  cursor: CustomerOrdersCursor | null,
): string | null {
  return cursor === null
    ? null
    : Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function throwInvalidCursor(): never {
  throw new HttpException(
    {
      code: "VALIDATION_ERROR",
      message: "Не удалось продолжить загрузку истории заказов.",
      details: null,
    },
    HttpStatus.BAD_REQUEST,
  );
}

function matchesOrderUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
