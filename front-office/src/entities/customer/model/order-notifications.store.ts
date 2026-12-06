import { defineStore } from "pinia";

import {
  createPushApi,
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
        this.enrollment = null;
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
        this.enrollment = null;
        this.version = null;
        this.subscription = null;
        this.state = unavailable;

        return;
      }

      const snapshot = this.snapshot();

      this.operation = "inspect";
      this.state = "checking";
      this.enrollment = null;

      return runWithOperationLock(this, async () => {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          const nativeSubscription =
            (await registration?.pushManager?.getSubscription()) ?? null;
          const subscription =
            nativeSubscription === null
              ? null
              : toPushSubscription(nativeSubscription);

          if (!this.owns(snapshot)) {
            return;
          }

          if (snapshot.accessToken !== null && snapshot.accountId !== null) {
            if (
              registration?.active == null ||
              registration.pushManager === undefined ||
              registration.active !== navigator.serviceWorker.controller
            ) {
              this.state = "worker_unavailable";

              return;
            }

            const dependencies = getOrderNotificationsDependencies();
            const publicKey = await dependencies.readProtected((accessToken) =>
              createPushApi(dependencies.apiClient).getPublicKey(accessToken),
            );

            if (!this.owns(snapshot)) {
              return;
            }

            this.enrollment = {
              registration,
              applicationServerKey: toApplicationServerKey(publicKey),
            };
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
            this.enrollment = null;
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
      const { accessToken, enrollment } = snapshot;

      if (accessToken === null || snapshot.accountId === null) {
        return;
      }

      const unavailable = getPushUnavailableState();

      if (unavailable !== null) {
        this.state = unavailable;

        return;
      }

      if (
        enrollment === null ||
        enrollment.registration.active === null ||
        enrollment.registration.active !== navigator.serviceWorker.controller
      ) {
        this.enrollment = null;
        this.state = "failed_enable";

        return;
      }

      const action = snapshot.association === "other" ? "transfer" : "enable";

      this.operation = action;

      return runWithOperationLock(this, async () => {
        let subscription: PushSubscriptionRequest | null = null;

        try {
          // Safari требует вызвать subscribe в исходном жесте пользователя.
          subscription = toPushSubscription(
            await enrollment.registration.pushManager.subscribe({
              applicationServerKey: enrollment.applicationServerKey,
              userVisibleOnly: true,
            }),
          );

          if (!this.owns(snapshot)) {
            return;
          }

          if (
            action === "transfer" &&
            (snapshot.subscription?.endpoint !== subscription.endpoint ||
              snapshot.subscription.keys.auth !== subscription.keys.auth ||
              snapshot.subscription.keys.p256dh !== subscription.keys.p256dh)
          ) {
            throw new Error("Push subscription changed before transfer.");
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
        } catch (error) {
          if (!this.owns(snapshot)) {
            return;
          }

          if (subscription === null) {
            const unavailable = getPushUnavailableState();
            const dismissed =
              error instanceof DOMException &&
              error.name === "NotAllowedError" &&
              "Notification" in window &&
              Notification.permission === "default";

            if (unavailable !== null) {
              this.state = unavailable;
            } else if (dismissed) {
              this.state =
                snapshot.association === "other"
                  ? "other_account"
                  : "off_current";
            } else {
              this.state = "failed_enable";
            }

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

      await runWithOperationLock(this, async () => {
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

        this.enrollment = null;
        this.association = null;
        this.version = null;
        this.state = this.accountId === null ? "anonymous_off" : "off_current";
        this.operation = null;
      });

      if (this.owns(snapshot) && this.state === "off_current") {
        await this.inspect();
      }
    },
    snapshot() {
      return {
        accountId: this.accountId,
        accessToken: this.accessToken,
        generation: this.generation,
        association: this.association,
        subscription: this.subscription,
        enrollment: this.enrollment,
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
    window.isSecureContext &&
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

  return (await registration?.pushManager?.getSubscription()) ?? null;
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

function toApplicationServerKey(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bytes = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const key = new Uint8Array(new ArrayBuffer(bytes.length));

  for (const [index, character] of Array.from(bytes).entries()) {
    key[index] = character.charCodeAt(0);
  }

  return key;
}

function toBase64(value: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(value)));
}
