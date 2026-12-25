import type { OrderReminderSettings } from "./order-reminders.types";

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
    inRange(value.pickupMinutes, 1, 60)
  );
}

export function resolveReminderSettings(
  settings: OrderReminderSettings,
): Required<OrderReminderSettings> {
  return {
    ...settings,
    repeatSeconds:
      settings.repeatSeconds ?? settings.secondSeconds - settings.firstSeconds,
    criticalNumber: settings.criticalNumber ?? 3,
    criticalMode: settings.criticalMode ?? "from",
    maxReminders: settings.maxReminders ?? null,
  };
}
