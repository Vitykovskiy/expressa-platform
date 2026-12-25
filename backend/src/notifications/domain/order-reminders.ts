import {
  minuteMs,
  reminderGapMs,
  reminderLifetimeMs,
} from "./order-reminders.constants";
import type {
  DueReminder,
  OrderAttention,
  ReminderDeadline,
  ReminderSource,
  OrderReminderKind,
} from "./order-reminders.types";

function firstDeadline(order: ReminderSource): ReminderDeadline | null {
  const { stage, settings, createdAt, acceptedAt, pickupAt, pickupMode } =
    order;

  if (stage === "CREATED") {
    return {
      reason: "confirmation",
      at: createdAt + settings.firstSeconds * 1000,
    };
  }

  if (acceptedAt === null) {
    return null;
  }

  if (pickupMode === "scheduled" && pickupAt !== null) {
    return {
      reason: "pickup",
      at: Math.max(
        acceptedAt + reminderGapMs,
        pickupAt - settings.pickupMinutes * minuteMs,
      ),
    };
  }

  return pickupMode === "asap"
    ? {
        reason: "preparation",
        at: acceptedAt + settings.checkMinutes * minuteMs,
      }
    : null;
}

function isCritical(
  { criticalNumber, criticalMode }: ReminderSource["settings"],
  number: number,
) {
  return (
    criticalNumber > 0 &&
    number > 0 &&
    (criticalMode === "every"
      ? number % criticalNumber === 0
      : number >= criticalNumber)
  );
}

export function isCriticalKind(kind: OrderReminderKind | null | undefined) {
  return kind === "unconfirmed" || kind === "waiting" || kind === "pickup";
}

function reminderKind(
  reason: OrderAttention["reason"],
  critical: boolean,
  number: number,
): OrderReminderKind {
  if (reason === "pickup") {
    return critical ? "pickup" : "upcoming";
  }

  if (reason === "preparation") {
    return critical ? "waiting" : "check";
  }

  if (critical) {
    return "unconfirmed";
  }

  return number === 1 ? "first" : "second";
}

export function orderAttention(order: ReminderSource): OrderAttention | null {
  const deadline = firstDeadline(order);

  if (!deadline || order.now < deadline.at) {
    return null;
  }

  // Перевод в работу снимает прежнюю тревогу. Лимит при этом остаётся общим.
  const fired = order.lastFiredAt !== null && order.lastFiredAt >= deadline.at;

  return {
    orderId: order.id,
    number: order.number,
    reason: deadline.reason,
    reminderNumber: order.reminderCount,
    // Правило действует со следующего события. Нельзя превратить старый сигнал в критический.
    critical:
      fired &&
      order.settings.criticalNumber !== 0 &&
      isCriticalKind(order.lastKind),
    waitMinutes: Math.floor((order.now - order.createdAt) / minuteMs),
  };
}

export function dueReminder(order: ReminderSource): DueReminder | null {
  const deadline = firstDeadline(order);
  const { maxReminders, repeatSeconds } = order.settings;
  const interval = repeatSeconds * 1000;
  const reminderNumber = order.reminderCount + 1;

  // Отсчитываем от фактического события, чтобы после простоя не догонять все сроки.
  if (
    !deadline ||
    order.now < deadline.at ||
    (maxReminders !== null && reminderNumber > maxReminders) ||
    (order.lastFiredAt !== null && order.now < order.lastFiredAt + interval)
  ) {
    return null;
  }

  return {
    id: order.id,
    stage: order.stage,
    kind: reminderKind(
      deadline.reason,
      isCritical(order.settings, reminderNumber),
      reminderNumber,
    ),
    reminderNumber,
    settings: order.settings,
    expiresAt: new Date(order.now + Math.min(reminderLifetimeMs, interval)),
  };
}
