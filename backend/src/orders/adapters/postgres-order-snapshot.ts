import type { OrderRow } from "./order-row.types";
import type { Queryable } from "./postgres-order-lifecycle.types";

export function queryOrderSnapshotItems(executor: Queryable, orderId: string) {
  return executor.query<OrderRow>(
    `SELECT id, product_id, price_choice_id, product_name, portion_label, quantity, unit_total, line_total
     FROM order_items
     WHERE order_id = $1
     ORDER BY sort_order`,
    [orderId],
  );
}

export function queryOrderSnapshotModifiers(
  executor: Queryable,
  orderId: string,
) {
  return executor.query<OrderRow>(
    `SELECT order_item_id, modifier_option_id, modifier_name, price_delta
     FROM order_item_modifiers
     WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = $1)
     ORDER BY order_item_id, sort_order`,
    [orderId],
  );
}
