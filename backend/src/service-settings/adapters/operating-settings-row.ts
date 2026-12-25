import type { OperatingSettings } from "../domain/operating-settings.types";
import {
  isOrderReminderSettings,
  resolveReminderSettings,
} from "../domain/order-reminders";
import {
  pickupSlotMinutes,
  serviceTimeZone,
} from "../domain/operating-settings.constants";
import {
  InvalidOperatingSettingsError,
  isSlotCapacity,
  isWeeklyHours,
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
    !isOrderReminderSettings(row.order_reminders) ||
    typeof row.slot_capacity !== "number" ||
    (row.updated_at !== null &&
      (!(row.updated_at instanceof Date) ||
        Number.isNaN(row.updated_at.getTime())))
  ) {
    throw new Error("Invalid PostgreSQL operating settings");
  }

  if (!isSlotCapacity(row.slot_capacity)) {
    throw new Error("Invalid persisted operating settings", {
      cause: new InvalidOperatingSettingsError(),
    });
  }

  return {
    weeklyHours: row.weekly_hours,
    orderReminders: resolveReminderSettings(row.order_reminders),
    slotCapacity: row.slot_capacity,
    slotMinutes: pickupSlotMinutes,
    timeZone: serviceTimeZone,
    updatedAt: row.updated_at,
  };
}
