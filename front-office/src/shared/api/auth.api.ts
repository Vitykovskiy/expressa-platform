import { authPaths, authStatuses } from "./auth.api.constants";
import { isCurrentUserProfile } from "./auth.api.profile";
import { bearerHeaders, isEmptyResponse, isInteger, isRecord } from "./client";
import type { ApiRequestClient } from "./client.types";
import type {
  AccessSession,
  AuthApi,
  OtpRequestMetadata,
} from "./auth.api.types";

export function createAuthApi(client: ApiRequestClient): AuthApi {
  return {
    requestOtp: (phone, intent) =>
      client.request(authPaths.requestOtp, isOtpRequestMetadata, {
        body: { phone, intent },
        method: "POST",
        expectedStatus: authStatuses.requestOtp,
      }),
    verifyOtp: (phone, code) =>
      withRefreshCookie(() =>
        client.request(authPaths.verifyOtp, isAccessSession, {
          body: { phone, code, context: "customer" },
          credentials: "include",
          method: "POST",
          expectedStatus: authStatuses.success,
        }),
      ),
    refresh: () =>
      withRefreshCookie(() =>
        client.request(authPaths.refresh, isAccessSession, {
          credentials: "include",
          method: "POST",
          expectedStatus: authStatuses.success,
        }),
      ),
    logout: (pushSubscription) =>
      withRefreshCookie(() =>
        client.request(authPaths.logout, isEmptyResponse, {
          body: { pushSubscription },
          credentials: "include",
          method: "POST",
          expectedStatus: authStatuses.logout,
        }),
      ),
    getCurrentUser: (accessToken) =>
      client.request(authPaths.currentUser, isCurrentUserProfile, {
        headers: bearerHeaders(accessToken),
        method: "GET",
        expectedStatus: authStatuses.success,
      }),
    updateName: (accessToken, name) =>
      client.request(authPaths.currentUser, isCurrentUserProfile, {
        headers: bearerHeaders(accessToken),
        method: "PATCH",
        body: { name },
        expectedStatus: authStatuses.success,
      }),
  };
}

// Ротация cookie и выход должны дождаться записи cookie другой вкладки.
function withRefreshCookie<T>(request: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;

  return locks
    ? locks.request("expressa-customer-refresh-cookie", request)
    : request();
}

function isAccessSession(value: unknown): value is AccessSession {
  return (
    isRecord(value) &&
    typeof value.accessToken === "string" &&
    value.accessToken !== "" &&
    value.tokenType === "Bearer" &&
    isPositiveInteger(value.expiresInSeconds)
  );
}

function isOtpRequestMetadata(value: unknown): value is OtpRequestMetadata {
  return (
    isRecord(value) &&
    isPositiveInteger(value.expiresInSeconds) &&
    isInteger(value.retryAfterSeconds) &&
    value.retryAfterSeconds >= 0 &&
    typeof value.reused === "boolean" &&
    (value.delivery === "sent" ||
      value.delivery === "test" ||
      value.delivery === "unconfirmed")
  );
}

function isPositiveInteger(value: unknown): value is number {
  return isInteger(value) && value > 0;
}
