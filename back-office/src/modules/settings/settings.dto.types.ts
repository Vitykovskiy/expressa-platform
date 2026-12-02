import type { DailyHours } from "./settings.types";
import type { serviceTimeZone } from "../../shared/service-time.constants";

export interface OperatingSettingsDto {
  readonly weeklyHours: readonly DailyHours[];
  readonly slotCapacity: number;
  readonly slotMinutes: 10;
  readonly timeZone: typeof serviceTimeZone;
  readonly updatedAt: string | null;
}
