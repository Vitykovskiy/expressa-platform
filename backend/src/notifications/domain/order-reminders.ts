import { minuteMs, reminderLifetimeMs } from "./order-reminders.constants";
import type {
  DueReminder,
  OrderAttention,
  ReminderSource,
} from "./order-reminders.types";

function pickupDeadline(order: ReminderSource): number | null {
  if (order.pickupMode !== "scheduled" || order.pickupAt === null) {
    return null;
  }

  return order.pickupAt - order.settings.pickupSeconds * 1000;
}

function attentionReason(
  order: ReminderSource,
): OrderAttention["reason"] | null {
  const age = order.now - order.createdAt;

  if (order.stage === "CREATED") {
    return age >= order.settings.repeatSeconds * 1000 ? "confirmation" : null;
  }

  if (order.acceptedAt === null) {
    return null;
  }

  const deadline = pickupDeadline(order);

  return deadline !== null && order.now >= deadline ? "pickup" : null;
}

export function orderAttention(order: ReminderSource): OrderAttention | null {
  const reason = attentionReason(order);

  if (!reason) {
    return null;
  }

  return {
    orderId: order.id,
    number: order.number,
    reason,
    reminderNumber: order.reminderCount,
    critical: false,
    waitMinutes: Math.floor((order.now - order.createdAt) / minuteMs),
  };
}

export function dueReminder(order: ReminderSource): DueReminder | null {
  const event = {
    id: order.id,
    stage: order.stage,
    reminderNumber: order.reminderCount + 1,
    settings: order.settings,
  };

  if (order.stage === "CREATED") {
    const interval = order.settings.repeatSeconds * 1000;

    // После простоя планируем один актуальный повтор, без серии пропущенных.
    if (order.now < (order.lastFiredAt ?? order.createdAt) + interval) {
      return null;
    }

    return {
      ...event,
      kind: "unconfirmed",
      expiresAt: new Date(order.now + Math.min(reminderLifetimeMs, interval)),
    };
  }

  const deadline = pickupDeadline(order);

  // При позднем подтверждении срок уже прошёл. Переход в PREPARING
  // и изменение настроек не должны повторять напоминание о том же слоте.
  if (
    deadline === null ||
    order.pickupAt === null ||
    order.acceptedAt === null ||
    order.acceptedAt >= deadline ||
    order.pickupReminderSent ||
    order.now < deadline ||
    order.now >= order.pickupAt
  ) {
    return null;
  }

  const expires = Math.min(order.pickupAt, deadline + reminderLifetimeMs);

  if (order.now >= expires) {
    return null;
  }

  return { ...event, kind: "upcoming", expiresAt: new Date(expires) };
}
