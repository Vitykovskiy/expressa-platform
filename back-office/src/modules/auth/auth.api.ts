import { parseApiHttpError } from "../../shared/api/http-error";
import { requestApi } from "../../shared/api/request";
import { OTP_REQUEST_ENDPOINT } from "./auth.api.constants";
import type { OtpRequestOutcome, RequestOtpDto } from "./auth.api.types";

export async function requestOtp(
  phone: string,
  intent: "continue" | "resend",
  signal: AbortSignal,
): Promise<OtpRequestOutcome> {
  const response = await requestApi(OTP_REQUEST_ENDPOINT, {
    method: "POST",
    body: { phone, intent },
    signal,
  });

  if (response.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (response.kind !== "http") {
    return { kind: "uncertain" };
  }

  const error = parseApiHttpError(response.body);

  if (response.status === 202 && isOtpRequestResponse(response.body)) {
    return { ...response.body, kind: "active" };
  }

  if (response.status === 429 && error?.code === "AUTH_RATE_LIMITED") {
    return {
      kind: "rate-limited",
      retryAfterSeconds: parseRetryAfterSeconds(response.retryAfter),
    };
  }

  if (response.status === 503) {
    return { kind: "unavailable" };
  }

  if (response.status === 400 && error?.code === "VALIDATION_ERROR") {
    return { kind: "invalid-phone" };
  }

  return { kind: "uncertain" };
}

function isOtpRequestResponse(value: unknown): value is RequestOtpDto {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (
    !("expiresInSeconds" in value) ||
    typeof value.expiresInSeconds !== "number" ||
    !Number.isSafeInteger(value.expiresInSeconds) ||
    value.expiresInSeconds <= 0
  ) {
    return false;
  }

  if (
    !("retryAfterSeconds" in value) ||
    typeof value.retryAfterSeconds !== "number" ||
    !Number.isSafeInteger(value.retryAfterSeconds) ||
    value.retryAfterSeconds < 0
  ) {
    return false;
  }

  return (
    "reused" in value &&
    typeof value.reused === "boolean" &&
    "delivery" in value &&
    (value.delivery === "sent" ||
      value.delivery === "unconfirmed" ||
      value.delivery === "test")
  );
}

function parseRetryAfterSeconds(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }

  const seconds = Number(value);

  return Number.isSafeInteger(seconds) ? seconds : null;
}
