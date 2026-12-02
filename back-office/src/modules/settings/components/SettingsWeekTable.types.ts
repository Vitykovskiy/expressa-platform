import type { DailyHours, SettingsFieldErrors } from "../settings.types";

export interface SettingsWeekTableProps {
  readonly weeklyHours: readonly DailyHours[];
  readonly errors?: SettingsFieldErrors["hours"] | undefined;
  readonly disabled: boolean;
}

export interface SettingsWeekTableEmits {
  update: [hours: readonly DailyHours[]];
}
