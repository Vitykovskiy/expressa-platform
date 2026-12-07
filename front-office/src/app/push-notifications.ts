/// <reference lib="webworker" />

import { precacheAndRoute } from "workbox-precaching";

import type { OrderNotification } from "./push-notifications.types";

declare let self: ServiceWorkerGlobalScope;

if (isServiceWorker()) {
  self.addEventListener("message", (event) => {
    const data: unknown = event.data;

    if (
      typeof data === "object" &&
      data !== null &&
      "type" in data &&
      data.type === "SKIP_WAITING"
    ) {
      void self.skipWaiting();
    }
  });
  self.addEventListener("activate", (event) => {
    event.waitUntil(self.clients.claim());
  });
  precacheAndRoute(self.__WB_MANIFEST);
  self.addEventListener("push", (event) => {
    const notification = readOrderNotification(event.data);

    if (notification === null) {
      return;
    }

    const supportsAndroidNotificationBadge =
      /Android.*Chrome\//i.test(self.navigator.userAgent) &&
      typeof Notification !== "undefined" &&
      "badge" in Notification.prototype;

    // Chrome on Android generates a large icon if the notification omits it.
    const notificationIcon = supportsAndroidNotificationBadge
      ? "/notification-card-transparent-1.png"
      : "/icon-kiosk-192.png";

    event.waitUntil(
      self.registration.showNotification(notification.title, {
        body: notification.body,
        icon: notificationIcon,
        badge: "/notification-badge-kiosk-96.png",
        data: { orderId: notification.orderId },
      }),
    );
  });
  self.addEventListener("notificationclick", (event) => {
    const orderUrl = toOrderUrl(event.notification.data);

    event.notification.close();
    if (orderUrl === null) {
      return;
    }

    event.waitUntil(self.clients.openWindow(orderUrl));
  });
}

export function toOrderUrl(value: unknown): string | null {
  if (!isRecord(value) || !isUuid(value.orderId)) {
    return null;
  }

  return `/orders/${value.orderId}`;
}

function isServiceWorker(): boolean {
  return "clients" in globalThis && "registration" in globalThis;
}

function readOrderNotification(
  data: PushMessageData | null,
): OrderNotification | null {
  let value: unknown;

  try {
    value = data?.json();
  } catch {
    return null;
  }

  return toOrderNotification(value);
}

function toOrderNotification(value: unknown): OrderNotification | null {
  if (
    !isRecord(value) ||
    typeof value.title !== "string" ||
    typeof value.body !== "string" ||
    !isUuid(value.orderId)
  ) {
    return null;
  }

  return { body: value.body, orderId: value.orderId, title: value.title };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
