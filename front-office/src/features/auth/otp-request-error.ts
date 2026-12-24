import { sessionErrorCodes } from "@/entities/customer/model/session.store.constants";
import { ApiError } from "@/shared/api/client";

export function isOtpRateLimited(error: unknown): boolean {
  return (
    error instanceof ApiError && error.code === sessionErrorCodes.otpRateLimited
  );
}
