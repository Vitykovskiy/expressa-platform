import { HttpException, HttpStatus } from "@nestjs/common";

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

function matchesOrderUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
