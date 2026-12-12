import { parseApiHttpError } from "../../shared/api/http-error";
import { requestApi } from "../../shared/api/request";
import type {
  ApiRequestOptions,
  ApiResult,
} from "../../shared/api/request.types";
import {
  INVALID_BEARER_HEADER_CHARACTERS,
  SESSION_ACCOUNT_ID_PATTERN,
  SESSION_ENDPOINTS,
  STAFF_REFRESH_COOKIE_LOCK,
} from "./session.constants";
import type {
  AccessTokenDto,
  CurrentUserDto,
  IdentityOutcome,
  RefreshSessionOutcome,
  TokenResponse,
  VerifySessionOutcome,
} from "./session.api.types";
import type { LogoutPushProof } from "./session.types";

export async function verifySession(
  phone: string,
  code: string,
  signal: AbortSignal,
): Promise<VerifySessionOutcome> {
  const response = await requestWithRefreshCookie(SESSION_ENDPOINTS.verify, {
    method: "POST",
    body: { phone, code, context: "staff" },
    signal,
  });

  if (response.kind === "http" && response.status === 401) {
    const error = parseApiHttpError(response.body);

    if (error?.code === "ACCESS_DENIED") {
      return { kind: "denied" };
    }

    if (error?.code === "AUTH_CODE_INVALID") {
      return { kind: "invalid-code" };
    }

    if (error?.code === "AUTH_CODE_EXPIRED") {
      return { kind: "expired-code" };
    }
  }

  return readTokenResponse(response);
}

export async function refreshSession(
  signal: AbortSignal,
): Promise<RefreshSessionOutcome> {
  const response = await requestWithRefreshCookie(SESSION_ENDPOINTS.refresh, {
    method: "POST",
    signal,
  });

  if (response.kind === "http" && response.status === 401) {
    return { kind: "anonymous" };
  }

  return readTokenResponse(response);
}

export async function readIdentity(
  accessToken: string,
  signal: AbortSignal,
): Promise<IdentityOutcome> {
  const response = await requestApi(SESSION_ENDPOINTS.identity, {
    method: "GET",
    accessToken,
    signal,
  });

  if (response.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (response.kind === "http" && response.status === 401) {
    return { kind: "anonymous" };
  }

  if (
    response.kind !== "http" ||
    response.status !== 200 ||
    !isCurrentUser(response.body)
  ) {
    return { kind: "uncertain" };
  }

  const { id, name, context, employee } = response.body;

  return {
    kind: "identity",
    identity: {
      id,
      name,
      context,
      employee:
        employee === null
          ? null
          : { role: employee.role, accessEnabled: employee.accessEnabled },
    },
  };
}

export async function endSession(
  signal: AbortSignal,
  pushSubscription: LogoutPushProof | null,
): Promise<boolean> {
  const response = await requestWithRefreshCookie(SESSION_ENDPOINTS.logout, {
    method: "POST",
    body: { pushSubscription },
    signal,
  });

  return response.kind === "no-content" && response.status === 204;
}

async function requestWithRefreshCookie(
  endpoint: string,
  options: ApiRequestOptions & { readonly signal: AbortSignal },
): Promise<ApiResult> {
  const locks = globalThis.navigator.locks;

  if (locks === undefined) {
    return requestApi(endpoint, options);
  }

  try {
    // При параллельном refresh старая cookie считается повторно использованной.
    return await locks.request(
      STAFF_REFRESH_COOKIE_LOCK,
      { signal: options.signal },
      () => requestApi(endpoint, options),
    );
  } catch {
    return { kind: options.signal.aborted ? "aborted" : "network-error" };
  }
}

function readTokenResponse(response: ApiResult): TokenResponse {
  if (response.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (
    response.kind === "http" &&
    response.status === 200 &&
    isAccessToken(response.body)
  ) {
    const { accessToken, expiresInSeconds } = response.body;

    return { kind: "token", accessToken, expiresInSeconds };
  }

  if (
    response.kind === "http" &&
    response.status === 503 &&
    parseApiHttpError(response.body)?.code === "SERVICE_UNAVAILABLE"
  ) {
    return { kind: "unavailable" };
  }

  return { kind: "uncertain" };
}

function isAccessToken(value: unknown): value is AccessTokenDto {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (
    !("accessToken" in value) ||
    typeof value.accessToken !== "string" ||
    value.accessToken.length === 0 ||
    INVALID_BEARER_HEADER_CHARACTERS.test(value.accessToken)
  ) {
    return false;
  }

  if (!("tokenType" in value) || value.tokenType !== "Bearer") {
    return false;
  }

  return (
    "expiresInSeconds" in value &&
    typeof value.expiresInSeconds === "number" &&
    Number.isSafeInteger(value.expiresInSeconds) &&
    value.expiresInSeconds > 0
  );
}

function isCurrentUser(value: unknown): value is CurrentUserDto {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (
    !("name" in value) ||
    (value.name !== null && typeof value.name !== "string")
  ) {
    return false;
  }

  if (
    !("id" in value) ||
    typeof value.id !== "string" ||
    value.id !== value.id.trim() ||
    !SESSION_ACCOUNT_ID_PATTERN.test(value.id)
  ) {
    return false;
  }

  if (
    !("phoneE164" in value) ||
    typeof value.phoneE164 !== "string" ||
    !/^\+7\d{10}$/.test(value.phoneE164)
  ) {
    return false;
  }

  if (
    !("context" in value) ||
    (value.context !== "customer" && value.context !== "staff")
  ) {
    return false;
  }

  if (!("customer" in value) || !("employee" in value)) {
    return false;
  }

  if (
    (value.context === "staff" && value.customer !== null) ||
    (value.context === "customer" && value.employee !== null)
  ) {
    return false;
  }

  if (value.customer !== null) {
    const customer = value.customer;

    if (
      value.name === null ||
      value.name.trim() === "" ||
      typeof customer !== "object" ||
      Array.isArray(customer) ||
      !("registeredAt" in customer) ||
      typeof customer.registeredAt !== "string" ||
      !isMembershipTimestamp(customer.registeredAt)
    ) {
      return false;
    }
  }

  if (value.employee !== null) {
    const employee = value.employee;

    if (
      typeof employee !== "object" ||
      Array.isArray(employee) ||
      !("role" in employee) ||
      (employee.role !== "barista" && employee.role !== "administrator") ||
      !("accessEnabled" in employee) ||
      typeof employee.accessEnabled !== "boolean"
    ) {
      return false;
    }
  }

  return true;
}

function isMembershipTimestamp(value: string): boolean {
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  ) {
    return false;
  }

  const calendarDate = value.slice(0, 10);

  return (
    new Date(`${calendarDate}T00:00:00Z`).toISOString().slice(0, 10) ===
    calendarDate
  );
}
