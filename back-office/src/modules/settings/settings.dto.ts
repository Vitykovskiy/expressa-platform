import { isApiTimestamp } from "../../shared/api/timestamp";
import { serviceTimeZone } from "../../shared/service-time.constants";
import { hasValidCapacity, isWeeklyHours } from "./settings.validation";
import type { OperatingSettingsDto } from "./settings.dto.types";
import { isReminderSettings } from "./reminder-settings";

export function isSettingsDto(value: unknown): value is OperatingSettingsDto {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  if (
    !("weeklyHours" in value) ||
    !isWeeklyHours(value.weeklyHours) ||
    !("slotCapacity" in value) ||
    typeof value.slotCapacity !== "number" ||
    !hasValidCapacity(value.slotCapacity) ||
    ("orderReminders" in value && !isReminderSettings(value.orderReminders))
  ) {
    return false;
  }

  if (
    !("slotMinutes" in value) ||
    value.slotMinutes !== 10 ||
    !("timeZone" in value) ||
    value.timeZone !== serviceTimeZone
  ) {
    return false;
  }

  return (
    "updatedAt" in value &&
    (value.updatedAt === null || isApiTimestamp(value.updatedAt))
  );
}
