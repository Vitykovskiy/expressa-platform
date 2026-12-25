export type OrderReminderSettings = {
  firstSeconds: number;
  secondSeconds: number;
  criticalSeconds: number;
  checkMinutes: number;
  criticalMinutes: number;
  pickupMinutes: number;
  repeatSeconds?: number;
  criticalMode?: "from" | "every";
  criticalNumber?: number;
  maxReminders?: number | null;
};
