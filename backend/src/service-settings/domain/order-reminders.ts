import type {
  OrderReminderIntervals,
  OrderReminderSettings,
} from "./order-reminders.types";

function inRange(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

export function isOrderReminderSettings(
  value: unknown,
): value is OrderReminderSettings {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.keys(value).every((key) =>
      [
        "firstSeconds",
        "secondSeconds",
        "criticalSeconds",
        "checkMinutes",
        "criticalMinutes",
        "pickupMinutes",
        "pickupSeconds",
        "repeatSeconds",
        "criticalMode",
        "criticalNumber",
        "maxReminders",
      ].includes(key),
    ) &&
    (!("repeatSeconds" in value) || inRange(value.repeatSeconds, 30, 3600)) &&
    (!("criticalNumber" in value) || inRange(value.criticalNumber, 0, 999)) &&
    (!("criticalMode" in value) ||
      value.criticalMode === "from" ||
      value.criticalMode === "every") &&
    (!("maxReminders" in value) ||
      value.maxReminders === null ||
      inRange(value.maxReminders, 1, 999)) &&
    "firstSeconds" in value &&
    inRange(value.firstSeconds, 30, 600) &&
    "secondSeconds" in value &&
    inRange(value.secondSeconds, value.firstSeconds + 30, 900) &&
    "criticalSeconds" in value &&
    inRange(value.criticalSeconds, value.secondSeconds + 30, 1800) &&
    "checkMinutes" in value &&
    inRange(value.checkMinutes, 1, 30) &&
    "criticalMinutes" in value &&
    inRange(value.criticalMinutes, value.checkMinutes + 1, 60) &&
    "pickupMinutes" in value &&
    inRange(value.pickupMinutes, 1, 60) &&
    (!("pickupSeconds" in value) ||
      (inRange(value.pickupSeconds, 30, 3600) &&
        Math.ceil(value.pickupSeconds / 60) === value.pickupMinutes))
  );
}

// Новые клиенты отправляют только два интервала. Прежние версии
// передают полный объект, который также сохраняется в JSONB.
export function isReminderInput(
  value: unknown,
): value is OrderReminderIntervals | OrderReminderSettings {
  return (
    isOrderReminderSettings(value) ||
    (typeof value === "object" &&
      value !== null &&
      Object.keys(value).length === 2 &&
      "repeatSeconds" in value &&
      inRange(value.repeatSeconds, 30, 3600) &&
      "pickupSeconds" in value &&
      inRange(value.pickupSeconds, 30, 3600))
  );
}

// При сохранении из прежней админки оставляем точные секунды, если
// сотрудник не менял отображаемое в ней число минут.
export function mergeReminderSettings(
  current: OrderReminderSettings | undefined,
  update: OrderReminderSettings | OrderReminderIntervals | undefined,
) {
  if (!update) {
    return current;
  }

  if ("pickupMinutes" in update) {
    const unchanged = update.pickupMinutes === current?.pickupMinutes;

    return {
      ...current,
      ...update,
      pickupSeconds:
        update.pickupSeconds ??
        (unchanged ? current.pickupSeconds : undefined) ??
        update.pickupMinutes * 60,
    };
  }

  return {
    ...current,
    ...update,
    pickupMinutes: Math.ceil(update.pickupSeconds / 60),
  };
}

export function resolveReminderSettings(
  settings: OrderReminderSettings,
): Required<OrderReminderSettings> {
  return {
    ...settings,
    pickupSeconds: settings.pickupSeconds ?? settings.pickupMinutes * 60,
    repeatSeconds:
      settings.repeatSeconds ?? settings.secondSeconds - settings.firstSeconds,
    criticalNumber: settings.criticalNumber ?? 3,
    criticalMode: settings.criticalMode ?? "from",
    maxReminders: settings.maxReminders ?? null,
  };
}
