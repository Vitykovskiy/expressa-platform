import {
  sessionErrorCodes,
  sessionMessages,
} from "@/entities/customer/model/session.store.constants";
import { ApiError } from "@/shared/api/client";

export function getOtpRequestErrorMessage(error: unknown): string {
  if (
    error instanceof ApiError &&
    error.code === sessionErrorCodes.otpRateLimited
  ) {
    return sessionMessages.otpRateLimited;
  }

  return sessionMessages.requestOtp;
}
