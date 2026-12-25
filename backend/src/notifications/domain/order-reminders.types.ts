import type { OrderReminderSettings } from "../../service-settings/domain/order-reminders.types";
import type { OrderPickupMode } from "../../orders/domain/order-lifecycle.types";

import type { reminderKinds } from "./order-reminders.constants";

export type OrderReminderKind = (typeof reminderKinds)[number];

export type ReminderSource = {
  id: string;
  number: string;
  stage: "CREATED" | "ACCEPTED" | "PREPARING";
  createdAt: number;
  acceptedAt: number | null;
  pickupMode: OrderPickupMode | null;
  pickupAt: number | null;
  now: number;
  settings: Required<OrderReminderSettings>;
  reminderCount: number;
  lastFiredAt: number | null;
  lastKind: OrderReminderKind | null;
};

export type OrderAttention = {
  orderId: string;
  number: string;
  reason: "confirmation" | "preparation" | "pickup";
  critical: boolean;
  reminderNumber: number;
  waitMinutes: number;
};

export type ReminderDeadline = { reason: OrderAttention["reason"]; at: number };
export type DueReminder = Pick<ReminderSource, "id" | "stage"> & {
  kind: OrderReminderKind;
  reminderNumber: number;
  settings: ReminderSource["settings"];
  expiresAt: Date;
};
