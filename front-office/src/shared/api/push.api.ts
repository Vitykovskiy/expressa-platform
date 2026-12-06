import {
  apiContractErrorCode,
  apiResponseContractErrorMessage,
} from "./client.constants";
import { ApiError, bearerHeaders, isEmptyResponse, isRecord } from "./client";
import type { ApiRequestClient } from "./client.types";
import type {
  PushAssociationResponse,
  PushApi,
  PushPublicKeyResponse,
  PushSubscriptionInspection,
} from "./push.api.types";

export type { PushSubscriptionRequest } from "./push.api.types";

export function createPushApi(client: ApiRequestClient): PushApi {
  return {
    async associateSubscription(accessToken, request) {
      return client.request(
        "/push/subscriptions/association",
        isAssociationResponse,
        {
          body: request,
          expectedStatus: 200,
          headers: bearerHeaders(accessToken),
          method: "PUT",
        },
      );
    },
    async deleteAssociation(accessToken, request): Promise<void> {
      await client.request("/push/subscriptions/association", isEmptyResponse, {
        body: request,
        expectedStatus: 204,
        headers: bearerHeaders(accessToken),
        method: "DELETE",
      });
    },
    async getPublicKey(accessToken): Promise<string> {
      const response = await client.request(
        "/push/public-key",
        isPushPublicKeyResponse,
        {
          expectedStatus: 200,
          headers: bearerHeaders(accessToken),
          method: "GET",
        },
      );

      if (!(await isP256PublicKey(response.publicKey))) {
        throw new ApiError({
          code: apiContractErrorCode,
          details: response,
          message: apiResponseContractErrorMessage,
          requestId: null,
          status: 200,
        });
      }

      return response.publicKey;
    },
    async inspectSubscription(accessToken, subscription) {
      return client.request(
        "/push/subscriptions/inspect",
        isSubscriptionInspection,
        {
          body: subscription,
          expectedStatus: 200,
          headers: bearerHeaders(accessToken),
          method: "POST",
        },
      );
    },
  };
}

function isAssociationResponse(
  value: unknown,
): value is PushAssociationResponse {
  return (
    isRecord(value) &&
    value.association === "current" &&
    typeof value.version === "string"
  );
}

function isSubscriptionInspection(
  value: unknown,
): value is PushSubscriptionInspection {
  return (
    isRecord(value) &&
    (value.association === "none" ||
      value.association === "current" ||
      value.association === "other") &&
    (typeof value.version === "string" || value.version === null)
  );
}

function isPushPublicKeyResponse(
  value: unknown,
): value is PushPublicKeyResponse {
  return (
    isRecord(value) &&
    typeof value.publicKey === "string" &&
    decodeVapidPublicKey(value.publicKey) !== null
  );
}

export function decodeVapidPublicKey(
  value: string,
): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/u.test(value)) {
    return null;
  }

  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const key = Uint8Array.from(decoded, (character) =>
      character.charCodeAt(0),
    );

    return key.length === 65 && key[0] === 4 ? key : null;
  } catch {
    return null;
  }
}

async function isP256PublicKey(value: string): Promise<boolean> {
  const key = decodeVapidPublicKey(value);

  if (key === null) {
    return false;
  }

  try {
    await crypto.subtle.importKey(
      "raw",
      key,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );

    return true;
  } catch {
    return false;
  }
}
