import type { OrderRequest } from "./order.types";
import type { OrderPickupMode } from "./order-lifecycle.types";
import { orderFingerprintUuid } from "./order-fingerprint.constants";

export function createOrderFingerprint(request: OrderRequest): string {
  return JSON.stringify({
    total: request.total,
    items: request.items
      .map((item) => ({
        productId: item.productId,
        priceChoiceId: item.priceChoiceId,
        modifierOptionIds: item.modifierOptionIds.toSorted(compareCodeUnits),
        quantity: item.quantity,
      }))
      .toSorted((left, right) =>
        compareCodeUnits(JSON.stringify(left), JSON.stringify(right)),
      ),
    ...(request.comment ? { comment: request.comment } : {}),
    ...(request.pickupSlotStart === undefined
      ? {}
      : { pickupSlotStart: request.pickupSlotStart }),
  });
}

function compareCodeUnits(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

/** Читаем исходный выбор окна только из распознанного запроса. */
export function readOrderPickupMode(
  fingerprint: unknown,
  pickupStart: Date | null,
): OrderPickupMode | null {
  if (typeof fingerprint !== "string" || pickupStart === null) {
    return null;
  }

  let request: unknown;

  try {
    request = JSON.parse(fingerprint);
  } catch {
    return null;
  }

  if (!isOrderRequestFingerprint(request)) {
    return null;
  }

  if (!Object.hasOwn(request, "pickupSlotStart")) {
    return "asap";
  }

  return request.pickupSlotStart === pickupStart.toISOString()
    ? "scheduled"
    : null;
}

function isOrderRequestFingerprint(
  value: unknown,
): value is Record<string, unknown> {
  if (!isObject(value)) {
    return false;
  }

  const { total, items } = value;
  const keyCount =
    2 +
    Number(Object.hasOwn(value, "pickupSlotStart")) +
    Number(Object.hasOwn(value, "comment"));

  return (
    Object.keys(value).length === keyCount &&
    (value.comment === undefined || typeof value.comment === "string") &&
    typeof total === "number" &&
    Number.isSafeInteger(total) &&
    total >= 0 &&
    Array.isArray(items) &&
    items.length > 0 &&
    items.every(isOrderRequestItem)
  );
}

function isOrderRequestItem(value: unknown): boolean {
  if (!isObject(value)) {
    return false;
  }

  const { productId, priceChoiceId, modifierOptionIds, quantity } = value;

  return (
    Object.keys(value).length === 4 &&
    isUuid(productId) &&
    (priceChoiceId === null || isUuid(priceChoiceId)) &&
    Array.isArray(modifierOptionIds) &&
    modifierOptionIds.every(isUuid) &&
    new Set(modifierOptionIds).size === modifierOptionIds.length &&
    typeof quantity === "number" &&
    Number.isSafeInteger(quantity) &&
    quantity > 0
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): boolean {
  return typeof value === "string" && orderFingerprintUuid.test(value);
}
