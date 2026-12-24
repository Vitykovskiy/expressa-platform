import {
  SETTINGS_CAPACITY_MAX,
  SETTINGS_CAPACITY_NON_DIGIT,
  SETTINGS_MESSAGES,
  SETTINGS_TIME_PATTERN,
  SETTINGS_WEEKDAYS,
} from "./settings.constants";
import type { DailyHours, SettingsDraft } from "./settings.types";
import { mapReminderFields, reminderErrors } from "./reminder-settings";

function validateHours(day: DailyHours) {
  const opensAt = !SETTINGS_TIME_PATTERN.test(day.opensAt);
  const closesAt = !SETTINGS_TIME_PATTERN.test(day.closesAt);

  if (opensAt || closesAt) {
    return { opensAt, closesAt, message: SETTINGS_MESSAGES.invalidTime };
  }

  if (day.opensAt >= day.closesAt) {
    return {
      opensAt: false,
      closesAt: true,
      message: SETTINGS_MESSAGES.invalidHours,
    };
  }

  return { opensAt: false, closesAt: false, message: "" };
}

export function isWeeklyHours(hours: unknown): hours is readonly DailyHours[] {
  return (
    Array.isArray(hours) &&
    hours.length === SETTINGS_WEEKDAYS.length &&
    hours.every((day: unknown) => {
      if (
        typeof day !== "object" ||
        day === null ||
        !("opensAt" in day) ||
        typeof day.opensAt !== "string" ||
        !("closesAt" in day) ||
        typeof day.closesAt !== "string"
      ) {
        return false;
      }

      return !validateHours({ opensAt: day.opensAt, closesAt: day.closesAt })
        .message;
    })
  );
}

export function hasValidCapacity(capacity: number): boolean {
  return (
    Number.isInteger(capacity) &&
    capacity >= 1 &&
    capacity <= SETTINGS_CAPACITY_MAX
  );
}

export function parseSettingsCapacity(text: string): number | null {
  if (text === "" || SETTINGS_CAPACITY_NON_DIGIT.test(text)) {
    return null;
  }

  const capacity = Number(text);

  return hasValidCapacity(capacity) ? capacity : null;
}

export function validateSettingsDraft(draft: SettingsDraft) {
  const reminders = draft.orderReminders;
  const orderReminders = reminders
    ? mapReminderFields((key) =>
        /^\d+$/.test(reminders[key]) ? Number(reminders[key]) : NaN,
      )
    : null;
  const errors = orderReminders ? reminderErrors(orderReminders) : {};
  const slotCapacity = parseSettingsCapacity(draft.slotCapacity);
  const hours = draft.weeklyHours.map(validateHours);
  const hoursValid =
    hours.length === SETTINGS_WEEKDAYS.length &&
    hours.every((day) => !day.message);

  return {
    input:
      hoursValid && slotCapacity !== null && !Object.keys(errors).length
        ? {
            weeklyHours: draft.weeklyHours,
            slotCapacity,
            ...(orderReminders && { orderReminders }),
          }
        : null,
    errors: {
      hours,
      reminders: errors,
      capacity: slotCapacity === null ? SETTINGS_MESSAGES.invalidCapacity : "",
    },
  };
}
