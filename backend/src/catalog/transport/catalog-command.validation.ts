import { validationError } from "./catalog-validation-error";

export function isCatalogUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export function assertCatalogUuid(
  value: unknown,
  path: string,
): asserts value is string {
  if (!isCatalogUuid(value)) {
    throw validationError([{ path, reason: "Must be a UUID" }]);
  }
}

export function requireCatalogRequestId(value: unknown): string {
  if (typeof value !== "string" || value === "") {
    throw validationError([{ path: "requestId", reason: "Must be present" }]);
  }

  return value;
}
