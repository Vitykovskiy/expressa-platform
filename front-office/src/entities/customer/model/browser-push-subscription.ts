import type { PushSubscriptionRequest } from "@/shared/api/push.api";

function supportsPush(): boolean {
  return (
    window.isSecureContext &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function getPushUnavailableState(): "unsupported" | "denied" | null {
  if (!supportsPush()) {
    return "unsupported";
  }

  return Notification.permission === "denied" ? "denied" : null;
}

export async function readLogoutPushSubscription(): Promise<PushSubscriptionRequest | null> {
  if (!supportsPush()) {
    return null;
  }

  const subscription = await readBrowserPushSubscription();

  return subscription === null ? null : toPushSubscription(subscription);
}

export async function readBrowserPushSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();

  return (await registration?.pushManager?.getSubscription()) ?? null;
}

export function toPushSubscription(
  value: PushSubscription,
): PushSubscriptionRequest {
  const p256dh = value.getKey("p256dh");
  const auth = value.getKey("auth");

  if (p256dh === null || auth === null) {
    throw new Error("Push subscription has no keys.");
  }

  return {
    endpoint: value.endpoint,
    keys: { auth: toBase64(auth), p256dh: toBase64(p256dh) },
  };
}

function toBase64(value: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(value)));
}
