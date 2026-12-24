import { REMINDER_FIELDS } from "./settings.constants";
import type { ReminderKey, Reminders } from "./settings.types";

export function mapReminderFields<T>(
  map: (key: ReminderKey) => T,
): Reminders<T> {
  return {
    firstSeconds: map("firstSeconds"),
    secondSeconds: map("secondSeconds"),
    criticalSeconds: map("criticalSeconds"),
    checkMinutes: map("checkMinutes"),
    criticalMinutes: map("criticalMinutes"),
    pickupMinutes: map("pickupMinutes"),
  };
}

export function reminderErrors(values: Reminders<number>) {
  const errors: Partial<Record<ReminderKey, string>> = {};

  for (const { key, min, max } of REMINDER_FIELDS) {
    if (
      !Number.isInteger(values[key]) ||
      values[key] < min ||
      values[key] > max
    ) {
      errors[key] = `Целое число от ${min} до ${max}`;
    }
  }

  if (values.secondSeconds < values.firstSeconds + 30) {
    errors.secondSeconds ??= "Минимум на 30 секунд позже первого";
  }

  if (values.criticalSeconds < values.secondSeconds + 30) {
    errors.criticalSeconds ??= "Минимум на 30 секунд позже повтора";
  }

  if (values.criticalMinutes <= values.checkMinutes) {
    errors.criticalMinutes ??= "Укажите время позже первого напоминания";
  }

  return errors;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isReminderSettings(value: unknown): value is Reminders<number> {
  if (!isRecord(value)) {
    return false;
  }

  const numbers = mapReminderFields((key) =>
    typeof value[key] === "number" ? value[key] : NaN,
  );

  return !Object.keys(reminderErrors(numbers)).length;
}

export function sameReminders<T>(
  a?: Reminders<T> | null,
  b?: Reminders<T> | null,
) {
  return REMINDER_FIELDS.every(({ key }) => a?.[key] === b?.[key]);
}
