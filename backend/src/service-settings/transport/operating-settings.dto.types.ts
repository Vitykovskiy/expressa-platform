import type { OperatingSettingsInput } from "../domain/operating-settings.types";
import type { serviceTimeZone } from "../domain/operating-settings.constants";

export type OperatingSettingsResponse = OperatingSettingsInput & {
  slotMinutes: 10;
  timeZone: typeof serviceTimeZone;
  updatedAt: string | null;
};
export type OperatingSettingsRequest = { requestId?: unknown };
