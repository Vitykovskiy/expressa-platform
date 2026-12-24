import {
  ORDER_SERVICE_DATE_FORMAT,
  ORDER_STAGE_VIEWS,
} from "./orders.constants";
import type { OrderFilter, OrderRecord, OrdersQuery } from "./orders.types";

export function formatServiceDate(date: Date) {
  const parts = Object.fromEntries(
    ORDER_SERVICE_DATE_FORMAT.formatToParts(date).map(({ type, value }) => [
      type,
      value,
    ]),
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function ordersForDate(
  orders: readonly OrderRecord[],
  date: string | null,
) {
  return orders.filter(
    (order) =>
      date === null || formatServiceDate(new Date(order.createdAt)) === date,
  );
}

export function filterAndSortOrders(
  orders: readonly OrderRecord[],
  filter: OrderFilter,
) {
  return orders
    .filter((order) => {
      const completed = order.rejection !== null || order.stage === "ISSUED";

      if (filter === "active" || filter === "attention") {
        return !completed;
      }

      return filter !== "completed" || completed;
    })
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
        left.id.localeCompare(right.id),
    );
}

export function matchesOrdersQuery(
  order: OrderRecord,
  query: OrdersQuery | null,
) {
  if (query === null) {
    return false;
  }

  if (query.stage !== null) {
    return order.stage === query.stage;
  }

  return (
    query.view === "all" ||
    (order.rejection === null && ORDER_STAGE_VIEWS[order.stage] === query.view)
  );
}
