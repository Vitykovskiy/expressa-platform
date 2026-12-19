import {
  ORDER_UUID,
  ORDER_PHONE,
  ORDER_ISO_TIMESTAMP,
  ORDER_SLOT_DURATION,
  ORDER_STAGES,
} from "./orders.constants";
import type {
  OrderDto,
  OrderCoreDto,
  OrderSnapshotItem,
  OrderStage,
  OrderHistoryEvent,
} from "./orders.types";

// `null` означает непригодный ответ; допускающие `null` поля проверяются внутри DTO.
export function parseOrder(value: unknown): OrderDto | null {
  try {
    const source = requireObject(value);
    const core = readCoreOrder(source);
    const customer = requireObject(source.customer);
    const name = customer.name === null ? null : requireText(customer.name);
    const pickup =
      source.pickupSlot === null ? null : requireObject(source.pickupSlot);
    const rejection =
      source.rejection === null ? null : requireObject(source.rejection);
    const pickupSlot =
      pickup === null
        ? null
        : {
            startsAt: requireTimestamp(pickup.startsAt),
            endsAt: requireTimestamp(pickup.endsAt),
          };

    if (
      pickupSlot !== null &&
      Date.parse(pickupSlot.endsAt) - Date.parse(pickupSlot.startsAt) !==
        ORDER_SLOT_DURATION
    ) {
      return null;
    }

    if (rejection !== null && core.stage === "ISSUED") {
      return null;
    }

    if (rejection !== null) {
      requireUuid(rejection.actorId);
    }

    return {
      ...core,
      customer: { ...core.customer, name },
      comment: source.comment == null ? null : requireText(source.comment),
      pickupSlot,
      pickupMode:
        source.pickupMode === "asap" || source.pickupMode === "scheduled"
          ? source.pickupMode
          : null,
      rejection:
        rejection === null
          ? null
          : {
              reason: requireText(rejection.reason),
              at: requireTimestamp(rejection.at),
            },
    };
  } catch {
    return null;
  }
}

// Текущие v2 accept/issue возвращают OrderCoreDto; v3 чтение/ready/reject — полный OrderDto.
export function parseOrderCore(value: unknown): OrderCoreDto | null {
  try {
    return readCoreOrder(requireObject(value));
  } catch {
    return null;
  }
}

function readCoreOrder(source: Record<string, unknown>): OrderCoreDto {
  const customer = requireObject(source.customer);
  const phoneE164 = requireText(customer.phoneE164);
  const snapshot = requireCollection(source.snapshot).map(readSnapshotItem);
  const currentStage = requireStage(source.stage);
  const events = readOrderHistory(source.events, currentStage);
  const total = requireNonnegativeInteger(source.total);
  const sum = snapshot.reduce((amount, row) => amount + row.lineTotal, 0);

  if (
    !ORDER_PHONE.test(phoneE164) ||
    snapshot.length === 0 ||
    !Number.isSafeInteger(sum) ||
    total !== sum
  ) {
    throw new TypeError("Некорректный снимок заказа");
  }

  return {
    id: requireUuid(source.id),
    number: requireText(source.number),
    createdAt: requireTimestamp(source.createdAt),
    total,
    stage: currentStage,
    customer: { id: requireUuid(customer.id), phoneE164 },
    snapshot,
    events,
  };
}

function readOrderHistory(
  value: unknown,
  currentStage: OrderStage,
): readonly OrderHistoryEvent[] {
  const events: OrderHistoryEvent[] = [];
  let previousStage: OrderStage = "CREATED";
  let previousTimestamp: number | null = null;

  // ready может вернуть сразу два события; каждое сохраняет один законный переход.
  for (const entry of requireCollection(value)) {
    const event = requireObject(entry);
    const from = requireStage(event.from);
    const to = requireStage(event.to);
    const occurredAt = requireTimestamp(event.occurredAt);
    const timestamp = Date.parse(occurredAt);

    if (
      from !== previousStage ||
      ORDER_STAGES.indexOf(to) !== ORDER_STAGES.indexOf(from) + 1 ||
      (previousTimestamp !== null && timestamp < previousTimestamp)
    ) {
      throw new TypeError("Некорректная история заказа");
    }

    events.push({
      actorId: requireUuid(event.actorId),
      actorName: event.actorName === null ? null : requireText(event.actorName),
      occurredAt,
      to,
    });
    previousStage = to;
    previousTimestamp = timestamp;
  }

  if (previousStage !== currentStage) {
    throw new TypeError("Стадия не соответствует истории заказа");
  }

  return events;
}

function readSnapshotItem(value: unknown): OrderSnapshotItem {
  const row = requireObject(value);
  const quantity = requireNonnegativeInteger(row.quantity);
  const unitTotal = requireNonnegativeInteger(row.unitTotal);
  const lineTotal = requireNonnegativeInteger(row.lineTotal);
  const modifierIds = new Set<string>();
  const modifiers = requireCollection(row.modifiers).map((value) => {
    const modifier = requireObject(value);

    modifierIds.add(requireUuid(modifier.modifierOptionId));

    return {
      modifierName: requireText(modifier.modifierName),
      priceDelta: requireNonnegativeInteger(modifier.priceDelta),
    };
  });

  if (
    quantity === 0 ||
    !Number.isSafeInteger(quantity * unitTotal) ||
    quantity * unitTotal !== lineTotal ||
    modifierIds.size !== modifiers.length
  ) {
    throw new TypeError("Некорректная позиция заказа");
  }

  requireUuid(row.productId);

  if (row.priceChoiceId !== null) {
    requireUuid(row.priceChoiceId);
  }

  return {
    productName: requireText(row.productName),
    portionLabel:
      row.portionLabel === null ? null : requireText(row.portionLabel),
    quantity,
    lineTotal,
    modifiers,
  };
}

function requireObject(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new TypeError("Некорректный объект заказа");
  }

  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireCollection(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new TypeError("Некорректный список заказа");
  }

  return value;
}

function requireText(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError("Некорректное поле заказа");
  }

  return value;
}

function requireNonnegativeInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new TypeError("Некорректная сумма заказа");
  }

  return value;
}

function requireUuid(value: unknown): string {
  const id = requireText(value);

  if (!ORDER_UUID.test(id)) {
    throw new TypeError("Некорректный идентификатор заказа");
  }

  return id;
}

function requireTimestamp(value: unknown): string {
  const result = requireText(value);

  if (
    !ORDER_ISO_TIMESTAMP.test(result) ||
    !Number.isFinite(Date.parse(result))
  ) {
    throw new TypeError("Некорректное время заказа");
  }

  const canonical = result.includes(".")
    ? result.replace(
        /\.(\d{1,3})Z$/,
        (_match, fraction: string) => `.${fraction.padEnd(3, "0")}Z`,
      )
    : result.replace(/Z$/, ".000Z");

  if (new Date(result).toISOString() !== canonical) {
    throw new TypeError("Некорректная календарная дата заказа");
  }

  return result;
}

function requireStage(value: unknown): OrderStage {
  const result = ORDER_STAGES.find((candidate) => candidate === value);

  if (result === undefined) {
    throw new TypeError("Некорректная стадия заказа");
  }

  return result;
}
