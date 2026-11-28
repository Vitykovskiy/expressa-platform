import { ApiError } from "./client";
import { apiContractErrorCode } from "./client.constants";

export function getCustomerErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (
    error instanceof ApiError &&
    error.code !== apiContractErrorCode &&
    error.status !== null &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return error.message.trim() || fallback;
  }

  return fallback;
}
