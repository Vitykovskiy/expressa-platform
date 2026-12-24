import type { AuthContext } from "../../auth/domain/auth.types";
import type { OrderReminderKind } from "../domain/order-reminders.types";
import type { PushSubscriptionProof } from "../domain/push-subscription-proof.types";

export type PushSubscriptionCommand = PushSubscriptionProof & {
  userId: string;
};
export type PushSubscription = PushSubscriptionCommand & {
  id: string;
  associationVersion: string;
  context: AuthContext;
};
export type PushAssociation = {
  association: "none" | "current" | "other";
  version: string | null;
};
export type PushRecipient = "customer" | "staff";
export type OrderPush = {
  recipient: PushRecipient;
  orderId: string;
  number: string;
  stage: "CREATED" | "ACCEPTED" | "PREPARING" | "READY" | "ISSUED" | "REJECTED";
  reminder?: OrderReminderKind;
  pickupAt?: Date;
  waitMinutes?: number;
  expiresAt?: Date;
  rejectionReason?: string;
  customerId: string;
};
export type PushNotification = {
  title: string;
  body: string;
  orderId: string;
  attention?: boolean;
  expiresAt?: number;
};
export type PushDeliveryResult = "sent" | "subscription-gone" | "rejected";

export type PushJob = {
  id: string;
  attempt: number;
  delivery: { subscription: PushSubscription; order: OrderPush } | null;
};

export interface PushSubscriptionRepository {
  deleteSnapshot(subscription: PushSubscription): Promise<void>;
  claimDue(orderId?: string): Promise<readonly PushJob[]>;
  finish(job: PushJob): Promise<void>;
  fail(job: PushJob, retrySeconds?: number): Promise<void>;
}

export interface PushSender {
  send(
    subscription: PushSubscription,
    notification: PushNotification,
  ): Promise<PushDeliveryResult>;
}
