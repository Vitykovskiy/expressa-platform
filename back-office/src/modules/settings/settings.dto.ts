import { serviceTimeZone } from "../../shared/service-time.constants";
import { SETTINGS_TIMESTAMP_PATTERN } from "./settings.constants";
import { hasValidCapacity, isWeeklyHours } from "./settings.validation";
import type { OperatingSettingsDto } from "./settings.dto.types";

export function isSettingsDto(value: unknown): value is OperatingSettingsDto {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  if (
    !("weeklyHours" in value) ||
    !isWeeklyHours(value.weeklyHours) ||
    !("slotCapacity" in value) ||
    typeof value.slotCapacity !== "number" ||
    !hasValidCapacity(value.slotCapacity)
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

  return "updatedAt" in value && isSettingsUpdatedAt(value.updatedAt);
}

function isSettingsUpdatedAt(value: unknown): value is string | null {
  if (value === null) {
    return true;
  }

  if (
    typeof value !== "string" ||
    !SETTINGS_TIMESTAMP_PATTERN.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    return false;
  }

  // Date.parse может нормализовать несуществующий день месяца.
  const calendarDay = value.slice(0, 10);
  const midnightUtc = Date.parse(`${calendarDay}T00:00:00.000Z`);

  return (
    Number.isFinite(midnightUtc) &&
    new Date(midnightUtc).toISOString().slice(0, 10) === calendarDay
  );
}
