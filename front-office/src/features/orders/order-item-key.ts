import type { OrderItem } from "@/shared/api/orders.api";

export function orderItemKey(item: OrderItem): string {
  return [
    item.productId,
    item.priceChoiceId ?? "other",
    ...item.modifiers.map((modifier) => modifier.modifierOptionId),
  ].join(":");
}
