import {
  displayMaskedPhone,
  displayPhone,
} from "../../../shared/ui/phone/phone";
import { ORDER_MESSAGES, ORDER_STAGE_LABELS } from "../orders.constants";
import { ORDER_STAGE_LABELS as ORDER_CARD_STAGE_LABELS } from "./OrderCard.constants";
import type {
  OrderHistoryEvent,
  OrderRecord,
  OrderSnapshotItem,
} from "../orders.types";
import type {
  OrderCardEvent,
  OrderCardLine,
  OrderCardModel,
} from "./OrderCard.types";
import {
  SOURCE_ORDER_STAGES,
  ORDER_DATE_FORMAT,
  ORDER_TIME_FORMAT,
  ORDER_PRICE_FORMAT,
  STAFF_PHONE_LABEL,
} from "./orders.presenter.constants";

/** Получает проверенную модель заказа и его сохранённый состав. */
export function toOrderCard(
  order: OrderRecord,
  options: {
    readonly showCreatedDate: boolean;
    readonly canOpenCustomer: boolean;
  },
): OrderCardModel {
  const rejection = order.rejection;
  const creation = options.showCreatedDate
    ? `Создан ${ORDER_DATE_FORMAT.format(new Date(order.createdAt))}`
    : "Создан";

  return {
    id: order.id,
    number: `#${order.number}`,
    stage: rejection === null ? SOURCE_ORDER_STAGES[order.stage] : "rejected",
    createdLabel: statusAt(creation, order.createdAt),
    pickupLabel: formatPickupLabel(order),
    customerId: options.canOpenCustomer ? order.customerId : null,
    customerName:
      order.customerName === null
        ? ORDER_MESSAGES.missingName
        : order.customerName,
    customerPhone: options.canOpenCustomer
      ? displayMaskedPhone(order.customerPhone)
      : displayPhone(order.customerPhone),
    totalLabel: ORDER_PRICE_FORMAT.format(order.total),
    // Позиции и события снимка неизменяемы: индекс сохраняет исходную идентичность.
    lines: order.items.map((item, index) =>
      toCardLine(item, `${order.id}:${index}`),
    ),
    statuses: toCardStatuses(order),
    comment: order.comment,
    rejectionReason: order.rejection?.reason ?? null,
  };
}

function formatPickupLabel(order: OrderRecord): string {
  const pickup = order.pickupSlot;

  if (pickup === null) {
    return ORDER_MESSAGES.missingPickup;
  }

  if (order.pickupMode === "asap") {
    return "В порядке очереди";
  }

  const startsAt = ORDER_TIME_FORMAT.format(new Date(pickup.startsAt));
  const endsAt = ORDER_TIME_FORMAT.format(new Date(pickup.endsAt));

  return `Выдача ${startsAt}–${endsAt}`;
}

function toCardLine(item: OrderSnapshotItem, key: string): OrderCardLine {
  const modifiers = item.modifiers.map(({ modifierName, priceDelta }) =>
    priceDelta === 0
      ? modifierName
      : `${modifierName}\u00a0(+${ORDER_PRICE_FORMAT.format(priceDelta)})`,
  );

  return {
    key,
    label: formatItemLabel(item),
    modifiers: modifiers.length === 0 ? null : modifiers.join(", "),
    total: ORDER_PRICE_FORMAT.format(item.lineTotal),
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
