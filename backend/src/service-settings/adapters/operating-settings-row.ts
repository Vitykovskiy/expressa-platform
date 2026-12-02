import type { OperatingSettings } from "../domain/operating-settings.types";
import { serviceTimeZone } from "../domain/operating-settings.constants";
import {
  isWeeklyHours,
  validateOperatingSettings,
} from "../domain/operating-settings";
import type { OperatingSettingsDatabaseRow } from "./postgres-operating-settings.repository.types";

export function readOperatingSettings(
  rows: OperatingSettingsDatabaseRow[],
): OperatingSettings {
  const row = rows[0];

  if (
    rows.length !== 1 ||
    row === undefined ||
    !isWeeklyHours(row.weekly_hours) ||
    typeof row.slot_capacity !== "number" ||
    (row.updated_at !== null &&
      (!(row.updated_at instanceof Date) ||
        Number.isNaN(row.updated_at.getTime())))
  ) {
    throw new Error("Invalid PostgreSQL operating settings");
  }

  const settings = {
    weeklyHours: row.weekly_hours,
    slotCapacity: row.slot_capacity,
  };

  try {
    validateOperatingSettings(settings);
  } catch (error) {
    throw new Error("Invalid persisted operating settings", { cause: error });
  }

  return {
    ...settings,
    slotMinutes: 10,
    timeZone: serviceTimeZone,
    updatedAt: row.updated_at,
  };
}
