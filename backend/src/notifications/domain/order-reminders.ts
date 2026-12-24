import {
  minuteMs,
  reminderGapMs,
  reminderLifetimeMs,
  reminderPollMs,
} from "./order-reminders.constants";
import type {
  DueReminder,
  OrderAttention,
  ReminderDeadline,
  ReminderSource,
} from "./order-reminders.types";

function pickupDeadlines(order: ReminderSource): ReminderDeadline[] {
  const { pickupAt, pickupMode, createdAt, settings } = order;

  if (pickupMode !== "scheduled" || pickupAt === null) {
    return [];
  }

  const deadlines: ReminderDeadline[] = [
    { kind: "upcoming", at: pickupAt - settings.pickupMinutes * minuteMs },
    { kind: "pickup", at: pickupAt },
  ];

  // Для заказа, принятого у самой границы окна, не догоняем прошедшие сроки.
  return deadlines.filter(({ at }) => at >= createdAt + reminderGapMs);
}

function deadlines(order: ReminderSource): ReminderDeadline[] {
  const { createdAt, settings, acceptedAt } = order;

  if (order.stage === "CREATED") {
    return [
      ...pickupDeadlines(order),
      { kind: "first", at: createdAt + settings.firstSeconds * 1000 },
      { kind: "second", at: createdAt + settings.secondSeconds * 1000 },
      { kind: "unconfirmed", at: createdAt + settings.criticalSeconds * 1000 },
    ];
  }

  if (order.pickupMode !== "asap" || acceptedAt === null) {
    return pickupDeadlines(order);
  }

  const grace = acceptedAt + minuteMs;
  const check = Math.max(createdAt + settings.checkMinutes * minuteMs, grace);
  const critical = Math.max(
    createdAt + settings.criticalMinutes * minuteMs,
    grace,
  );
  const result: ReminderDeadline[] = [{ kind: "waiting", at: critical }];

  if (check + minuteMs <= critical) {
    result.unshift({ kind: "check", at: check });
  }

  return result;
}

export function orderAttention(order: ReminderSource): OrderAttention | null {
  const { stage, settings, now, pickupAt, pickupMode } = order;
  const age = now - order.createdAt;
  const base = {
    orderId: order.id,
    number: order.number,
    waitMinutes: Math.floor(age / minuteMs),
  };

  if (stage === "CREATED") {
    return age < settings.firstSeconds * 1000
      ? null
      : {
          ...base,
          reason: "confirmation",
          critical: age >= settings.criticalSeconds * 1000,
        };
  }

  if (
    pickupMode === "scheduled" &&
    pickupAt !== null &&
    now >= pickupAt - settings.pickupMinutes * minuteMs
  ) {
    return { ...base, reason: "pickup", critical: false };
  }

  if (
    pickupMode !== "asap" ||
    order.acceptedAt === null ||
    age < settings.checkMinutes * minuteMs
  ) {
    return null;
  }

  return {
    ...base,
    reason: "preparation",
    critical:
      age >= settings.criticalMinutes * minuteMs &&
      now >= order.acceptedAt + minuteMs,
  };
}

export function dueReminder(order: ReminderSource): DueReminder | null {
  const timeline = deadlines(order).sort((a, b) => a.at - b.at);
  const current = timeline.findLast(({ at }) => at <= order.now);

  if (!current || order.fired.includes(current.kind)) {
    return null;
  }

  // Берём только последний актуальный повод. При совпадении у подтверждения приоритет.
  const next = timeline.find(({ at }) => at > order.now);
  const expires = Math.min(
    current.at + reminderLifetimeMs,
    next?.at ?? Infinity,
  );

  // После паузы не отправляем запоздалый повтор непосредственно перед следующим сроком.
  const critical = current.kind === "unconfirmed" || current.kind === "waiting";

  if (
    order.now >= expires ||
    (!critical &&
      next &&
      order.now - current.at >= reminderPollMs &&
      next.at - order.now < reminderGapMs)
  ) {
    return null;
  }

  return {
    id: order.id,
    stage: order.stage,
    kind: current.kind,
    expiresAt: new Date(expires),
  };
}
