import type {
  OrderSnapshotItem,
  OrderSnapshotModifier,
} from "../domain/order.types";
import {
  readInteger,
  readNonNegativeInteger,
  readNullableString,
  readPositiveInteger,
  readString,
} from "./order-row";
import type { OrderRow } from "./order-row.types";

export function groupOrderSnapshotModifiers(
  rows: readonly OrderRow[],
): ReadonlyMap<string, readonly OrderSnapshotModifier[]> {
  const byItem = new Map<string, OrderSnapshotModifier[]>();

  for (const row of rows) {
    const id = readString(row, "order_item_id");
    const values = byItem.get(id) ?? [];

    values.push({
      modifierOptionId: readString(row, "modifier_option_id"),
      modifierName: readString(row, "modifier_name"),
      priceDelta: readInteger(row, "price_delta"),
    });
    byItem.set(id, values);
  }

  return byItem;
}

export function parseOrderSnapshotItem(
  row: OrderRow,
): Omit<OrderSnapshotItem, "modifiers"> {
  return {
    productId: readString(row, "product_id"),
    priceChoiceId: readNullableString(row, "price_choice_id"),
    productName: readString(row, "product_name"),
    portionLabel: readNullableString(row, "portion_label"),
    quantity: readPositiveInteger(row, "quantity"),
    unitTotal: readNonNegativeInteger(row, "unit_total"),
    lineTotal: readNonNegativeInteger(row, "line_total"),
  };
}
