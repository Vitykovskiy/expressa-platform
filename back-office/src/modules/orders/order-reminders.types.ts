import type { OrdersContext } from "./orders.types";

export interface OrderReminder {
  readonly orderId: string;
  readonly number: string;
  readonly reason: "confirmation" | "preparation" | "pickup";
  readonly critical: boolean;
  readonly reminderNumber?: number;
  readonly waitMinutes: number;
}

export interface ReminderDialogProps {
  readonly context: OrdersContext;
  readonly blocked: boolean;
  readonly online: boolean;
}

export interface ReminderDialogEmits {
  sessionExpired: [];
  openOrder: [id: string | undefined];
}
