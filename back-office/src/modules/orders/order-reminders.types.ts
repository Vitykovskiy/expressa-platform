export interface OrderReminder {
  readonly orderId: string;
  readonly number: string;
  readonly reason: "confirmation" | "preparation" | "pickup";
  readonly critical: boolean;
  readonly reminderNumber?: number;
  readonly waitMinutes: number;
}
