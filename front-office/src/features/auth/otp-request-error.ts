import {
  sessionErrorCodes,
  sessionMessages,
} from "@/entities/customer/model/session.store.constants";
import { ApiError } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";

export function getOtpRequestErrorMessage(error: unknown): string {
  if (
    error instanceof ApiError &&
    error.code === sessionErrorCodes.otpRateLimited
  ) {
    return sessionMessages.otpRateLimited;
  }

  return getCustomerErrorMessage(error, sessionMessages.requestOtp);
}
