import { REMINDER_FIELDS } from "./settings.constants";
import type { ReminderKey, Reminders } from "./settings.types";

export function mapReminderFields<T>(
  map: (key: ReminderKey) => T,
): Reminders<T> {
  return {
    repeatSeconds: map("repeatSeconds"),
    pickupSeconds: map("pickupSeconds"),
  };
}

export function parseReminderDraft(
  draft: Reminders<string>,
): Reminders<number> {
  return mapReminderFields((key) =>
    /^\d+$/.test(draft[key]) ? Number(draft[key]) : NaN,
  );
}

export function reminderErrors(values: Reminders<number>) {
  const errors: Partial<Record<ReminderKey, string>> = {};

  for (const { key, min, max } of REMINDER_FIELDS) {
    const value = values[key];

    if (!Number.isInteger(value) || value < min || value > max) {
      errors[key] = `Целое число от ${min} до ${max}`;
    }
  }

  return errors;
}

export function isReminderSettings(value: unknown): value is Reminders<number> {
  if (
    !value ||
    typeof value !== "object" ||
    !("repeatSeconds" in value) ||
    typeof value.repeatSeconds !== "number" ||
    !("pickupSeconds" in value) ||
    typeof value.pickupSeconds !== "number"
  ) {
    return false;
  }

  return !Object.keys(
    reminderErrors({
      repeatSeconds: value.repeatSeconds,
      pickupSeconds: value.pickupSeconds,
    }),
  ).length;
}

export function sameReminders<T>(
  a?: Reminders<T> | null,
  b?: Reminders<T> | null,
) {
  return REMINDER_FIELDS.every(({ key }) => a?.[key] === b?.[key]);
}
