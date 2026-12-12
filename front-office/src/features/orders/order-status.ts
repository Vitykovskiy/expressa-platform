import type {
  CustomerOrder,
  OrderPickupSlot,
} from "@/shared/api/orders.api.types";
import {
  formatServiceTimeRange,
  getServiceDay,
} from "@/shared/lib/service-time";
import {
  datedOrderNumberPattern,
  orderCreationDateFormatter,
  orderStatusMessages,
} from "./order-status.constants";

export function isOrderRejected(order: CustomerOrder): boolean {
  return order.rejection != null;
}

export function canCustomerCancelOrder(order: CustomerOrder): boolean {
  return order.stage === "CREATED" && !isOrderRejected(order);
}

export function isOrderIssued(order: CustomerOrder): boolean {
  return !isOrderRejected(order) && order.stage === "ISSUED";
}

export function isOrderTerminal(order: CustomerOrder): boolean {
  return isOrderRejected(order) || order.stage === "ISSUED";
}

export function formatCustomerOrderNumber(number: string): string {
  const dailyNumber = datedOrderNumberPattern.exec(number)?.[1];

  if (dailyNumber === undefined || dailyNumber === "000") {
    return number;
  }

  return dailyNumber;
}

export function formatOrderCreatedAt(createdAt: string): string {
  return orderCreationDateFormatter.format(new Date(createdAt));
}

export function formatHistoricalOrderDate(
  createdAt: string,
  now: Date,
): string | null {
  // День сервиса не зависит от часового пояса устройства.
  const creationDay = getServiceDay(Date.parse(createdAt));
  const currentDay = getServiceDay(now.getTime());

  if (creationDay === currentDay) {
    return null;
  }

  return `Создан ${formatOrderCreatedAt(createdAt)}`;
}

export function formatOrderPickupSlot(
  slot: OrderPickupSlot | null | undefined,
): string {
  if (slot == null) {
    return orderStatusMessages.pickupUnassigned;
  }

  return `Время получения: ${formatServiceTimeRange(slot.startsAt, slot.endsAt)}`;
}
