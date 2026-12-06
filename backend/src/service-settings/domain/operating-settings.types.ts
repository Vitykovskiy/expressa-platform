import type {
  pickupSlotMinutes,
  serviceTimeZone,
} from "./operating-settings.constants";

export type DailyHours = { opensAt: string; closesAt: string };
export type OperatingSettingsInput = {
  weeklyHours: readonly DailyHours[];
  slotCapacity: number;
};
export type OperatingSettings = OperatingSettingsInput & {
  slotMinutes: typeof pickupSlotMinutes;
  timeZone: typeof serviceTimeZone;
  updatedAt: Date | null;
};
