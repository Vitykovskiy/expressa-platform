import { ORDER_MESSAGES, ORDER_STAGE_LABELS } from "../orders.constants";
import { ORDER_STAGE_LABELS as ORDER_CARD_STAGE_LABELS } from "./OrderCard.constants";
import type {
  OrderHistoryEvent,
  OrderRecord,
  OrderSnapshotItem,
} from "../orders.types";
import type {
  OrderCardDetails,
  OrderCardEvent,
  OrderCardLine,
  OrderCardModel,
} from "./OrderCard.types";
import {
  SOURCE_ORDER_STAGES,
  ORDER_TIME_FORMAT,
  STAFF_PHONE_LABEL,
} from "./orders.presenter.constants";

/** Получает проверенную модель заказа и его сохранённый состав. */
export function toOrderCard(order: OrderRecord): OrderCardModel {
  const pickup = order.pickupSlot;
  const rejection = order.rejection;

  return {
    id: order.id,
    number: `#${order.number}`,
    stage: rejection === null ? SOURCE_ORDER_STAGES[order.stage] : "rejected",
    pickupTime:
      pickup === null
        ? ORDER_MESSAGES.missingPickup
        : ORDER_TIME_FORMAT.format(new Date(pickup.startsAt)),
    customerName:
      order.customerName === null
        ? ORDER_MESSAGES.missingName
        : order.customerName,
    itemsSummary: order.items.map(formatItemLabel).join(", "),
    totalLabel: `${order.total} ₽`,
    details: toOrderDetails(order),
  };
}

function toOrderDetails(order: OrderRecord): OrderCardDetails {
  const pickup = order.pickupSlot;

  return {
    phone: order.customerPhone,
    pickup:
      pickup === null
        ? ORDER_MESSAGES.missingPickup
        : `${ORDER_TIME_FORMAT.format(new Date(pickup.startsAt))}–${ORDER_TIME_FORMAT.format(new Date(pickup.endsAt))}`,
    // Позиции и события снимка неизменяемы: индекс сохраняет исходную идентичность.
    lines: order.items.map((item, index) =>
      toCardLine(item, `${order.id}:${index}`),
    ),
    statuses: toCardStatuses(order),
    rejectionReason: order.rejection?.reason ?? null,
  };
}

function toCardLine(item: OrderSnapshotItem, key: string): OrderCardLine {
  const modifiers = item.modifiers.map(
    (modifier) => `${modifier.modifierName} (+${modifier.priceDelta} ₽)`,
  );

  return {
    key,
    label: formatItemLabel(item),
    modifiers: modifiers.length === 0 ? null : modifiers.join(", "),
    total: `${item.lineTotal} ₽`,
  };
}

function toCardStatuses(order: OrderRecord): OrderCardEvent[] {
  const statuses = [
    { key: "created", label: statusAt("Создан", order.createdAt) },
    ...order.events.map(toCardEvent),
  ];

  if (order.rejection !== null) {
    statuses.push({
      key: "rejected",
      label: statusAt(ORDER_CARD_STAGE_LABELS.rejected, order.rejection.at),
    });
  }

  return statuses;
}

function toCardEvent(event: OrderHistoryEvent, index: number): OrderCardEvent {
  const stage = statusAt(ORDER_STAGE_LABELS[event.to], event.occurredAt);
  const actor = event.actorName?.trim();
  const hasName =
    actor && actor !== event.actorId && !STAFF_PHONE_LABEL.test(actor);

  return {
    key: `event:${index}`,
    label: hasName ? `${stage}, ${actor}` : stage,
  };
}

function statusAt(label: string, timestamp: string): string {
  return `${label} в ${ORDER_TIME_FORMAT.format(new Date(timestamp))}`;
}

function formatItemLabel(item: OrderSnapshotItem): string {
  const portion = item.portionLabel === null ? "" : ` ${item.portionLabel}`;
  const quantity = item.quantity === 1 ? "" : `${item.quantity} × `;

  return `${quantity}${item.productName}${portion}`;
}
