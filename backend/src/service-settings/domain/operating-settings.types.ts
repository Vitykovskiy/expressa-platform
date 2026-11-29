import type { serviceTimeZone } from "./operating-settings.constants";

export type OperatingSettingsInput = {
  opensAt: string;
  closesAt: string;
  slotCapacity: number;
};
export type OperatingSettings = OperatingSettingsInput & {
  slotMinutes: 10;
  timeZone: typeof serviceTimeZone;
  updatedAt: Date | null;
};
