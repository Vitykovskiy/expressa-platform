import type { serviceTimeZone } from "./operating-settings.constants";

export type DailyHours = { opensAt: string; closesAt: string };
export type OperatingSettingsInput = {
  weeklyHours: readonly DailyHours[];
  slotCapacity: number;
};
export type OperatingSettings = OperatingSettingsInput & {
  slotMinutes: 10;
  timeZone: typeof serviceTimeZone;
  updatedAt: Date | null;
};
