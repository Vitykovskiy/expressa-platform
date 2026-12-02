import { serviceTimeZone } from "../../shared/service-time.constants";
import { SETTINGS_TIMESTAMP_PATTERN } from "./settings.constants";
import { hasValidCapacity, isWeeklyHours } from "./settings.validation";
import type { OperatingSettingsDto } from "./settings.dto.types";

export function parseSettingsDto(value: unknown): OperatingSettingsDto | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  if (
    !("weeklyHours" in value) ||
    !isWeeklyHours(value.weeklyHours) ||
    !("slotCapacity" in value) ||
    typeof value.slotCapacity !== "number" ||
    !hasValidCapacity(value.slotCapacity)
  ) {
    return null;
  }

  if (
    !("slotMinutes" in value) ||
    value.slotMinutes !== 10 ||
    !("timeZone" in value) ||
    value.timeZone !== serviceTimeZone
  ) {
    return null;
  }

  if (!("updatedAt" in value) || !isSettingsUpdatedAt(value.updatedAt)) {
    return null;
  }

  const dto: OperatingSettingsDto = {
    weeklyHours: value.weeklyHours,
    slotCapacity: value.slotCapacity,
    slotMinutes: value.slotMinutes,
    timeZone: value.timeZone,
    updatedAt: value.updatedAt,
  };

  return dto;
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
