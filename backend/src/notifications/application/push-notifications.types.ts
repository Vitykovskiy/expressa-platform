import type { AuthContext } from "../../auth/domain/auth.types";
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
  stage: "CREATED" | "ACCEPTED" | "READY" | "ISSUED" | "REJECTED";
  rejectionReason?: string;
  customerId: string;
};
export type PushNotification = { title: string; body: string; orderId: string };
export type PushDeliveryResult = "sent" | "subscription-gone";

export interface PushSubscriptionRepository {
  deleteSnapshot(subscription: PushSubscription): Promise<void>;
  findForUser(userId: string): Promise<readonly PushSubscription[]>;
  findForStaff(): Promise<readonly PushSubscription[]>;
}

export interface PushSender {
  send(
    subscription: PushSubscription,
    notification: PushNotification,
  ): Promise<PushDeliveryResult>;
}
