import type { serviceTimeZone } from "../../shared/service-time.constants";

export interface OperatingSettingsDto {
  readonly opensAt: string;
  readonly closesAt: string;
  readonly slotCapacity: number;
  readonly slotMinutes: 10;
  readonly timeZone: typeof serviceTimeZone;
  readonly updatedAt: string | null;
}
