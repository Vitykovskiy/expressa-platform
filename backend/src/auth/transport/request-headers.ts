import type { AuthenticatedRequest } from "./current-auth.decorator.types";

export function readBearerToken(value: unknown): string | null {
  return typeof value === "string" && /^Bearer [^\s]+$/.test(value)
    ? value.slice("Bearer ".length)
    : null;
}

export function hasRequestHeaders(
  value: unknown,
): value is AuthenticatedRequest {
  return (
    typeof value === "object" &&
    value !== null &&
    "headers" in value &&
    typeof value.headers === "object" &&
    value.headers !== null
  );
}
