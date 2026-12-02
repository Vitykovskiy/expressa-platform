import { minuteTimePattern, weekLength } from "./operating-settings.constants";
import type {
  DailyHours,
  OperatingSettingsInput,
} from "./operating-settings.types";

export class InvalidOperatingSettingsError extends Error {
  constructor() {
    super("Проверьте рабочие часы каждого дня и вместимость слота.");
  }
}

function isDailyHours(day: unknown): day is DailyHours {
  return (
    typeof day === "object" &&
    day !== null &&
    "opensAt" in day &&
    typeof day.opensAt === "string" &&
    "closesAt" in day &&
    typeof day.closesAt === "string" &&
    Object.keys(day).length === 2 &&
    minuteTimePattern.test(day.opensAt) &&
    minuteTimePattern.test(day.closesAt) &&
    day.opensAt < day.closesAt
  );
}

export function isWeeklyHours(hours: unknown): hours is readonly DailyHours[] {
  return (
    Array.isArray(hours) &&
    hours.length === weekLength &&
    hours.every(isDailyHours)
  );
}

export function validateOperatingSettings(value: OperatingSettingsInput): void {
  if (
    !isWeeklyHours(value.weeklyHours) ||
    !Number.isInteger(value.slotCapacity) ||
    value.slotCapacity < 1 ||
    value.slotCapacity > 2147483647
  ) {
    throw new InvalidOperatingSettingsError();
  }
}
