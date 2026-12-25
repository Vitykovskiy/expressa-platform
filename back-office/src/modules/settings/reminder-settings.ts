import { REMINDER_FIELDS } from "./settings.constants";
import type { ReminderKey, Reminders } from "./settings.types";

export function mapReminderFields<T>(
  map: (key: ReminderKey) => T,
): Record<ReminderKey, T> {
  return {
    firstSeconds: map("firstSeconds"),
    checkMinutes: map("checkMinutes"),
    pickupMinutes: map("pickupMinutes"),
    repeatSeconds: map("repeatSeconds"),
    criticalNumber: map("criticalNumber"),
    maxReminders: map("maxReminders"),
  };
}

export function parseReminderDraft(
  draft: Reminders<string>,
): Reminders<number> {
  const values = mapReminderFields((key) =>
    /^\d+$/.test(draft[key]) ? Number(draft[key]) : NaN,
  );
  // Предыдущая версия API требует последовательных сроков для старых клиентов.
  const secondSeconds = Math.max(draft.secondSeconds, values.firstSeconds + 30);

  return {
    ...values,
    criticalMode: draft.criticalMode,
    maxReminders: draft.maxReminders === "" ? null : values.maxReminders,
    secondSeconds,
    criticalSeconds: Math.max(draft.criticalSeconds, secondSeconds + 30),
    criticalMinutes: Math.max(draft.criticalMinutes, values.checkMinutes + 1),
  };
}

export function reminderErrors(values: Reminders<number>) {
  const errors: Partial<Record<ReminderKey, string>> = {};

  for (const { key, min, max } of REMINDER_FIELDS) {
    const value = values[key];

    if (key === "maxReminders" && value === null) {
      continue;
    }

    if (
      value === null ||
      !Number.isInteger(value) ||
      value < min ||
      value > max
    ) {
      errors[key] = `Целое число от ${min} до ${max}`;
    }
  }

  return errors;
}

export function isReminderSettings(value: unknown): value is Reminders<number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const settings = value as Reminders<number>;

  return (
    (settings.criticalMode === "every" || settings.criticalMode === "from") &&
    Object.keys(reminderErrors(settings)).length === 0 &&
    Number.isInteger(settings.secondSeconds) &&
    settings.secondSeconds >= settings.firstSeconds + 30 &&
    settings.secondSeconds <= 900 &&
    Number.isInteger(settings.criticalSeconds) &&
    settings.criticalSeconds >= settings.secondSeconds + 30 &&
    settings.criticalSeconds <= 1800 &&
    Number.isInteger(settings.criticalMinutes) &&
    settings.criticalMinutes > settings.checkMinutes &&
    settings.criticalMinutes <= 60
  );
}

export function sameReminders<T>(
  a?: Reminders<T> | null,
  b?: Reminders<T> | null,
) {
  return (
    a?.criticalMode === b?.criticalMode &&
    REMINDER_FIELDS.every(({ key }) => a?.[key] === b?.[key])
  );
}
