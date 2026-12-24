import {
  LEGACY_PUSH_WORKER_PATH,
  PUSH_UUID,
  PUSH_WORKER_PATH,
} from "./notifications.constants";
import {
  NATIVE_INTENT_PROTOCOL,
  NATIVE_INTENT_REPLY_TIMEOUT,
} from "./native-intent.constants";
import type {
  NativeIntentAction,
  NativeOrderIntent,
} from "./native-intent.types";

export function parseNativeViewChallenge(value: unknown): string | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("type" in value) ||
    value.type !== "expressa-view-request"
  ) {
    return null;
  }

  if (
    !("challenge" in value) ||
    typeof value.challenge !== "string" ||
    !PUSH_UUID.test(value.challenge)
  ) {
    return null;
  }

  return value.challenge;
}

export function parseNativeOrderIntent(
  value: unknown,
): NativeOrderIntent | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("type" in value) ||
    value.type !== "expressa-order-click"
  ) {
    return null;
  }

  if (
    !("id" in value) ||
    typeof value.id !== "string" ||
    !PUSH_UUID.test(value.id)
  ) {
    return null;
  }

  if (
    !("orderId" in value) ||
    typeof value.orderId !== "string" ||
    !PUSH_UUID.test(value.orderId)
  ) {
    return null;
  }

  if (
    !("lifetime" in value) ||
    typeof value.lifetime !== "string" ||
    !PUSH_UUID.test(value.lifetime)
  ) {
    return null;
  }

  if (
    !("expiresAt" in value) ||
    typeof value.expiresAt !== "number" ||
    !Number.isSafeInteger(value.expiresAt) ||
    value.expiresAt <= Date.now()
  ) {
    return null;
  }

  return {
    type: value.type,
    id: value.id,
    orderId: value.orderId,
    attention: "attention" in value && value.attention === true,
    lifetime: value.lifetime,
    expiresAt: value.expiresAt,
  };
}

export async function currentIntentWorker(): Promise<globalThis.ServiceWorker | null> {
  if (!("serviceWorker" in globalThis.navigator)) {
    return null;
  }

  try {
    const registration =
      await globalThis.navigator.serviceWorker.getRegistration("/");
    const controller = globalThis.navigator.serviceWorker.controller;
    const origin = globalThis.location.origin;

    if (
      registration?.active !== controller ||
      controller?.state !== "activated"
    ) {
      return null;
    }

    if (
      registration.scope !== `${origin}/` ||
      ![PUSH_WORKER_PATH, LEGACY_PUSH_WORKER_PATH].some(
        (path) =>
          controller.scriptURL === new globalThis.URL(path, origin).href,
      )
    ) {
      return null;
    }

    return controller;
  } catch {
    return null;
  }
}

export function requestNativeIntent(
  worker: globalThis.ServiceWorker,
  action: NativeIntentAction,
  lifetime: string,
  intent: NativeOrderIntent | null = null,
): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new globalThis.MessageChannel();
    const timer = setTimeout(() => finish(false), NATIVE_INTENT_REPLY_TIMEOUT);

    function finish(accepted: boolean) {
      clearTimeout(timer);
      channel.port1.close();
      channel.port2.close();
      resolve(accepted);
    }

    channel.port1.onmessage = (event: globalThis.MessageEvent<unknown>) => {
      const data = event.data;

      finish(
        typeof data === "object" &&
          data !== null &&
          "accepted" in data &&
          data.accepted === true,
      );
    };

    try {
      worker.postMessage(
        { type: NATIVE_INTENT_PROTOCOL, action, lifetime, intent },
        [channel.port2],
      );
    } catch {
      finish(false);
    }
  });
}
