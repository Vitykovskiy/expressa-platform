import type { PushSubscriptionRequest } from "@/shared/api/push.api";
import type { PushSubscriptionAssociation } from "@/shared/api/push.api.types";
import type { ApiClient } from "@/shared/api/client";

export type NotificationPresentationState =
  | "anonymous_off"
  | "anonymous_subscription"
  | "checking"
  | "denied"
  | "failed_check"
  | "failed_disable"
  | "failed_enable"
  | "off_current"
  | "on_current"
  | "other_account"
  | "unsupported"
  | "worker_unavailable";

export type NotificationOperation =
  "disable" | "enable" | "inspect" | "transfer" | null;

type PushEnrollment = {
  registration: ServiceWorkerRegistration;
  applicationServerKey: Uint8Array<ArrayBuffer>;
};

export type OrderNotificationsState = {
  accountId: string | null;
  generation: number;
  association: PushSubscriptionAssociation | null;
  operation: NotificationOperation;
  enrollment: PushEnrollment | null;
  state: NotificationPresentationState;
  subscription: PushSubscriptionRequest | null;
  version: string | null;
};

export type OrderNotificationsDependencies = {
  apiClient: ApiClient;
  requireAccessToken(): Promise<string>;
  readProtected<T>(read: (accessToken: string) => Promise<T>): Promise<T>;
};
