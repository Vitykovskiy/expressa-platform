import { requestApi } from "../../shared/api/request";
import { isStaffAccessDenied } from "../../shared/api/http-error";
import { ORDER_REMINDERS_ENDPOINT, ORDER_UUID } from "./orders.constants";
import type { OrderReminder } from "./order-reminders.types";
import type { OrdersContext } from "./orders.types";

function isReminder(value: unknown): value is OrderReminder {
  return (
    typeof value === "object" &&
    value !== null &&
    "orderId" in value &&
    typeof value.orderId === "string" &&
    ORDER_UUID.test(value.orderId) &&
    "number" in value &&
    typeof value.number === "string" &&
    value.number.trim() !== "" &&
    "critical" in value &&
    typeof value.critical === "boolean" &&
    (!("reminderNumber" in value) ||
      (typeof value.reminderNumber === "number" &&
        Number.isSafeInteger(value.reminderNumber) &&
        value.reminderNumber >= 0)) &&
    "reason" in value &&
    (value.reason === "confirmation" ||
      value.reason === "preparation" ||
      value.reason === "pickup") &&
    "waitMinutes" in value &&
    typeof value.waitMinutes === "number" &&
    Number.isSafeInteger(value.waitMinutes) &&
    value.waitMinutes >= 0
  );
}

export async function readReminders(
  context: OrdersContext,
  signal: AbortSignal,
): Promise<readonly OrderReminder[] | "expired" | null> {
  const response = await requestApi(ORDER_REMINDERS_ENDPOINT, {
    method: "GET",
    accessToken: context.accessToken,
    signal,
  });

  if (isStaffAccessDenied(response)) {
    return "expired";
  }

  if (
    response.kind !== "http" ||
    response.status !== 200 ||
    !Array.isArray(response.body) ||
    !response.body.every(isReminder)
  ) {
    return null;
  }

  return response.body;
}
