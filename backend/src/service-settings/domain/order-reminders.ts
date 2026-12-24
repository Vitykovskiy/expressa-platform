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
    Object.keys(value).length === 6 &&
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
