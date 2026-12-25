export type OrderReminderIntervals = {
  repeatSeconds: number;
  pickupSeconds: number;
};

export type OrderReminderSettings = {
  firstSeconds: number;
  secondSeconds: number;
  criticalSeconds: number;
  checkMinutes: number;
  criticalMinutes: number;
  pickupMinutes: number;
  pickupSeconds?: number;
  repeatSeconds?: number;
  criticalMode?: "from" | "every";
  criticalNumber?: number;
  maxReminders?: number | null;
};
