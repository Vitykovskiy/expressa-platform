import type {
  OrderReminderIntervals,
  OrderReminderSettings,
} from "./order-reminders.types";
import type {
  pickupSlotMinutes,
  serviceTimeZone,
} from "./operating-settings.constants";

export type DailyHours = { opensAt: string; closesAt: string };
export type OperatingSettingsInput = {
  weeklyHours: readonly DailyHours[];
  slotCapacity: number;
  orderReminders?: OrderReminderSettings | OrderReminderIntervals;
};
export type OperatingSettings = Omit<
  OperatingSettingsInput,
  "orderReminders"
> & {
  orderReminders?: OrderReminderSettings;
  slotMinutes: typeof pickupSlotMinutes;
  timeZone: typeof serviceTimeZone;
  updatedAt: Date | null;
};
