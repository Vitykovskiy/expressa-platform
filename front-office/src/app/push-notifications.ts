/// <reference lib="webworker" />

import { matchPrecache, precacheAndRoute } from "workbox-precaching";

import {
  APP_SHELL_PATH,
  CACHED_LAUNCH_NETWORK_TIMEOUT_MS,
  PRECACHE_URL_OPTIONS,
} from "./push-notifications.constants";
import type { OrderNotification } from "./push-notifications.types";

declare let self: ServiceWorkerGlobalScope;

if (isServiceWorker()) {
  self.addEventListener("message", (event) => {
    const message: unknown = event.data;

    if (isRecord(message) && message.type === "SKIP_WAITING") {
      event.waitUntil(self.skipWaiting());
    }
  });
  self.addEventListener("activate", (event) => {
    event.waitUntil(self.clients.claim());
  });
  self.addEventListener("fetch", (event) => {
    if (isCachedLaunchNavigation(event.request)) {
      event.respondWith(fetchLaunchDocument(event.request));
    }
  });
  precacheAndRoute(self.__WB_MANIFEST, PRECACHE_URL_OPTIONS);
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

function isCachedLaunchNavigation(request: Request): boolean {
  if (request.mode !== "navigate" || request.method !== "GET") {
    return false;
  }

  const { origin, pathname, searchParams } = new URL(request.url);
  const matchesShell =
    pathname === APP_SHELL_PATH ||
    (pathname.endsWith("/") &&
      pathname + PRECACHE_URL_OPTIONS.directoryIndex === APP_SHELL_PATH) ||
    (PRECACHE_URL_OPTIONS.cleanURLs && pathname + ".html" === APP_SHELL_PATH);

  return (
    origin === self.location.origin &&
    matchesShell &&
    [...searchParams.keys()].every((key) =>
      PRECACHE_URL_OPTIONS.ignoreURLParametersMatching.some((pattern) =>
        pattern.test(key),
      ),
    )
  );
}

async function fetchLaunchDocument(request: Request): Promise<Response> {
  const cachedShell = await matchPrecache(APP_SHELL_PATH).catch(
    () => undefined,
  );
  const abort = new AbortController();
  const deadline = cachedShell
    ? setTimeout(() => abort.abort(), CACHED_LAUNCH_NETWORK_TIMEOUT_MS)
    : undefined;

  try {
    const response = await fetch(request, {
      cache: "no-store",
      signal: abort.signal,
    });

    if (!cachedShell) {
      return response;
    }

    if (response.status >= 500) {
      return cachedShell;
    }

    // Keep the fallback available even when the response stalls after headers.
    await response.clone().arrayBuffer();

    return response;
  } catch {
    return cachedShell ?? Response.error();
  } finally {
    clearTimeout(deadline);
  }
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
