import { defineStore } from "pinia";

import {
  createPushApi,
  decodeVapidPublicKey,
  type PushSubscriptionRequest,
} from "@/shared/api/push.api";
import type { LogoutPushSubscription } from "@/shared/api/auth.api.types";
import { initialOrderNotificationsState } from "./order-notifications.store.constants";
import { getOrderNotificationsDependencies } from "./order-notifications.store.dependencies";
import type { OrderNotificationsState } from "./order-notifications.store.types";

const operationLocks = new WeakSet<object>();

export const useOrderNotificationsStore = defineStore("order-notifications", {
  state: (): OrderNotificationsState => ({ ...initialOrderNotificationsState }),
  actions: {
    setSession(accountId: string | null, accessToken: string | null): void {
      if (this.accountId === accountId && this.accessToken === accessToken) {
        return;
      }

      const accountChanged = this.accountId !== accountId;

      this.generation += 1;
      this.accountId = accountId;
      this.accessToken = accessToken;
      this.operation = null;
      if (accountChanged) {
        this.association = null;
        this.publicKey = null;
        this.version = null;
        this.subscription = null;
        this.state = "checking";
      }
    },
    async inspect(): Promise<void> {
      if (this.operation !== null || operationLocks.has(this)) {
        return;
      }

      const unavailable = getPushUnavailableState();

      if (unavailable !== null) {
        this.association = null;
        this.version = null;
        this.subscription = null;
        this.state = unavailable;

        return;
      }

      const snapshot = this.snapshot();

      this.operation = "inspect";
      this.state = "checking";

      return runWithOperationLock(this, async () => {
        try {
          if (snapshot.accessToken !== null && snapshot.accountId !== null) {
            const dependencies = getOrderNotificationsDependencies();
            const publicKey = await dependencies.readProtected((accessToken) =>
              createPushApi(dependencies.apiClient).getPublicKey(accessToken),
            );

            if (!this.owns(snapshot)) {
              return;
            }

            this.publicKey = publicKey;
          }

          const subscription = await getBrowserSubscription();

          if (!this.owns(snapshot)) {
            return;
          }

          if (subscription === null) {
            this.association = null;
            this.subscription = null;
            this.version = null;
            this.state =
              this.accountId === null ? "anonymous_off" : "off_current";

            return;
          }

          if (snapshot.accessToken === null || snapshot.accountId === null) {
            this.subscription = subscription;
            this.state = "anonymous_subscription";

            return;
          }

          const inspection = await inspectPushSubscription(subscription);

          if (!this.owns(snapshot)) {
            return;
          }

          this.association = inspection.association;
          this.subscription = subscription;
          this.version = inspection.version;

          if (inspection.association === "current") {
            this.state = "on_current";
          } else if (inspection.association === "other") {
            this.state = "other_account";
          } else {
            this.state = "off_current";
          }
        } catch {
          if (this.owns(snapshot)) {
            this.state = "failed_check";
          }
        } finally {
          if (this.owns(snapshot)) {
            this.operation = null;
          }
        }
      });
    },
    async readLogoutPushSubscription(): Promise<LogoutPushSubscription | null> {
      if (!supportsPush()) {
        return null;
      }

      return getBrowserSubscription();
    },
    async enable(): Promise<void> {
      if (this.operation !== null || operationLocks.has(this)) {
        return;
      }

      const snapshot = this.snapshot();
      const accessToken = snapshot.accessToken;

      if (accessToken === null || snapshot.accountId === null) {
        return;
      }

      const unavailable = getPushUnavailableState();

      if (unavailable !== null) {
        this.state = unavailable;

        return;
      }

      if (navigator.serviceWorker.controller === null) {
        this.state = "failed_enable";

        return;
      }

      const action = snapshot.association === "other" ? "transfer" : "enable";

      this.operation = action;

      return runWithOperationLock(this, async () => {
        let subscription: PushSubscriptionRequest | null = null;

        try {
          const permission =
            Notification.permission === "default"
              ? await Notification.requestPermission()
              : Notification.permission;

          if (!this.owns(snapshot)) {
            return;
          }

          if (permission !== "granted") {
            this.state = "denied";

            return;
          }

          subscription = await getOrCreateBrowserSubscription(
            accessToken,
            snapshot.publicKey,
            () => this.owns(snapshot),
          );
          if (subscription === null || !this.owns(snapshot)) {
            return;
          }

          const response = await createPushApi(
            getOrderNotificationsDependencies().apiClient,
          ).associateSubscription(accessToken, {
            action,
            expectedVersion: action === "transfer" ? snapshot.version : null,
            subscription,
          });

          if (!this.owns(snapshot)) {
            return;
          }

          this.subscription = subscription;
          this.version = response.version;
          this.association = "current";
          this.state = "on_current";
        } catch {
          if (!this.owns(snapshot)) {
            return;
          }

          if (subscription === null) {
            this.state = "failed_enable";

            return;
          }

          try {
            const inspection = await inspectPushSubscription(subscription);

            if (!this.owns(snapshot)) {
              return;
            }

            this.association = inspection.association;
            this.subscription = subscription;
            this.version = inspection.version;

            if (inspection.association === "current") {
              this.state = "on_current";

              return;
            }
          } catch {
            // При ошибке повторной проверки ниже остаётся явное состояние для повтора.
          }

          if (this.owns(snapshot)) {
            this.state = "failed_enable";
          }
        } finally {
          if (this.owns(snapshot)) {
            this.operation = null;
          }
        }
      });
    },
    async disable(): Promise<void> {
      if (this.operation !== null || operationLocks.has(this)) {
        return;
      }

      const snapshot = this.snapshot();
      const subscription = snapshot.subscription;

      if (subscription === null) {
        return;
      }

      this.operation = "disable";

      return runWithOperationLock(this, async () => {
        let serverStopped = false;
        let localStopped: boolean;

        try {
          if (
            snapshot.association === "current" &&
            snapshot.accessToken !== null &&
            snapshot.version !== null
          ) {
            await createPushApi(
              getOrderNotificationsDependencies().apiClient,
            ).deleteAssociation(snapshot.accessToken, {
              expectedVersion: snapshot.version,
              subscription,
            });
            serverStopped = true;
          }
        } catch {
          // Даже при ошибке сервера пытаемся отключить локальную подписку.
          // Успешное отключение прекращает доставку на устройство.
        }

        try {
          const browserSubscription = await readBrowserPushSubscription();

          if (browserSubscription === null) {
            localStopped = true;
          } else {
            await browserSubscription.unsubscribe();
            const observed = await readBrowserPushSubscription();

            localStopped = observed === null;
          }
        } catch {
          localStopped = false;
        }

        if (!this.owns(snapshot)) {
          return;
        }

        if (!localStopped && !serverStopped) {
          this.state = "failed_disable";
          this.operation = null;

          return;
        }

        if (localStopped) {
          this.subscription = null;
        }

        this.association = null;
        this.version = null;
        this.state = this.accountId === null ? "anonymous_off" : "off_current";
        this.operation = null;
      });
    },
    snapshot() {
      return {
        accountId: this.accountId,
        accessToken: this.accessToken,
        generation: this.generation,
        association: this.association,
        subscription: this.subscription,
        publicKey: this.publicKey,
        version: this.version,
      };
    },
    owns(
      snapshot: Pick<
        OrderNotificationsState,
        "accountId" | "accessToken" | "generation"
      >,
    ): boolean {
      return (
        this.accountId === snapshot.accountId &&
        this.accessToken === snapshot.accessToken &&
        this.generation === snapshot.generation
      );
    },
  },
});

async function runWithOperationLock(
  store: object,
  operation: () => Promise<void>,
): Promise<void> {
  operationLocks.add(store);
  try {
    await operation();
  } finally {
    operationLocks.delete(store);
  }
}

function supportsPush(): boolean {
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

function getPushUnavailableState(): "unsupported" | "denied" | null {
  if (!supportsPush()) {
    return "unsupported";
  }

  return Notification.permission === "denied" ? "denied" : null;
}

function inspectPushSubscription(subscription: PushSubscriptionRequest) {
  const dependencies = getOrderNotificationsDependencies();

  return dependencies.readProtected((token) =>
    createPushApi(dependencies.apiClient).inspectSubscription(
      token,
      subscription,
    ),
  );
}

async function getBrowserSubscription(): Promise<PushSubscriptionRequest | null> {
  const subscription = await readBrowserPushSubscription();

  return subscription === null ? null : toPushSubscription(subscription);
}

async function readBrowserPushSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();

  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function getOrCreateBrowserSubscription(
  accessToken: string,
  preparedPublicKey: string | null,
  ownsOperation: () => boolean,
): Promise<PushSubscriptionRequest | null> {
  const registration = await navigator.serviceWorker.getRegistration();

  if (!ownsOperation()) {
    return null;
  }

  if (registration === undefined || registration.active === null) {
    throw new Error("Push service worker is not active.");
  }

  const current = await registration.pushManager.getSubscription();

  if (!ownsOperation()) {
    return null;
  }

  if (current !== null) {
    return toPushSubscription(current);
  }

  const publicKey =
    preparedPublicKey ??
    (await createPushApi(
      getOrderNotificationsDependencies().apiClient,
    ).getPublicKey(accessToken));

  if (!ownsOperation()) {
    return null;
  }

  const applicationServerKey = decodeVapidPublicKey(publicKey);

  if (applicationServerKey === null) {
    throw new Error("Invalid VAPID public key.");
  }

  const subscription = await registration.pushManager.subscribe({
    applicationServerKey,
    userVisibleOnly: true,
  });

  return toPushSubscription(subscription);
}

function toPushSubscription(value: PushSubscription): PushSubscriptionRequest {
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
