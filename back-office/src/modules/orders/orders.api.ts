import type { AccessTokenSource } from "../../shared/api/request.types";
import { requestApi } from "../../shared/api/request";
import {
  isStaffAccessDenied,
  parseApiHttpError,
} from "../../shared/api/http-error";
import {
  ORDER_ACTION_PATHS,
  ORDER_ACTION_STAGES,
  ORDERS_ENDPOINT,
} from "./orders.constants";
import { parseOrderCore, parseOrder } from "./orders.dto";
import type {
  OrderDto,
  OrderRecord,
  OrderReadOutcome,
  OrdersReadOutcome,
  OrdersQuery,
  OrderAction,
  OrderCommandOutcome,
} from "./orders.types";

export async function readOrders(
  accessToken: AccessTokenSource,
  query: OrdersQuery,
  signal: AbortSignal,
): Promise<OrdersReadOutcome> {
  const params = new URLSearchParams();

  if (query.date) {
    params.set("date", query.date);
  }

  if (query.number !== null) {
    params.set("number", query.number);
  }

  if (query.stage !== null) {
    params.set("stage", query.stage);
  } else {
    params.set("view", query.view);
  }

  const result = await requestApi(`${ORDERS_ENDPOINT}?${params}`, {
    method: "GET",
    accessToken,
    signal,
  });

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (
    result.kind !== "http" ||
    result.status !== 200 ||
    !Array.isArray(result.body)
  ) {
    return { kind: "failed" };
  }

  const orders: OrderDto[] = [];
  const orderIds = new Set<string>();

  for (const value of result.body) {
    const order = parseOrder(value);

    if (order === null || orderIds.has(order.id)) {
      return { kind: "failed" };
    }

    orderIds.add(order.id);
    orders.push(order);
  }

  return { kind: "loaded", orders };
}

export async function readOrder(
  accessToken: AccessTokenSource,
  id: string,
  signal: AbortSignal,
): Promise<OrderReadOutcome> {
  const result = await requestApi(
    `${ORDERS_ENDPOINT}/${encodeURIComponent(id)}`,
    { method: "GET", accessToken, signal },
  );

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  if (
    result.status === 404 &&
    parseApiHttpError(result.body)?.code === "ORDER_NOT_FOUND"
  ) {
    return { kind: "not-found" };
  }

  const order = result.status === 200 ? parseOrder(result.body) : null;

  return order === null || order.id !== id
    ? { kind: "failed" }
    : { kind: "loaded", order };
}

export async function sendOrderCommand(
  accessToken: AccessTokenSource,
  order: OrderRecord,
  action: OrderAction,
  reason: string,
  signal: AbortSignal,
): Promise<OrderCommandOutcome> {
  const result = await requestApi(
    `${ORDER_ACTION_PATHS[action]}/${encodeURIComponent(order.id)}/${action}`,
    {
      method: "POST",
      accessToken,
      signal,
      body: commandBody(action, reason),
    },
  );

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  const error = parseApiHttpError(result.body);

  if (result.status === 409 && error?.code === "ORDER_STAGE_CONFLICT") {
    return { kind: "conflict" };
  }

  if (result.status === 404 && error?.code === "ORDER_NOT_FOUND") {
    return { kind: "not-found" };
  }

  if (result.status !== 200) {
    return { kind: "failed" };
  }

  const updated = parseCommandOrder(result.body, order, action);

  if (
    updated === null ||
    updated.id !== order.id ||
    updated.customer.id !== order.customerId
  ) {
    return { kind: "failed" };
  }

  if (action === "reject") {
    if (updated.rejection?.reason !== reason) {
      return { kind: "failed" };
    }
  } else if (
    updated.stage !== ORDER_ACTION_STAGES[action] ||
    updated.rejection !== null
  ) {
    return { kind: "failed" };
  }

  return { kind: "confirmed", order: updated };
}

function parseCommandOrder(
  body: unknown,
  original: OrderRecord,
  action: OrderAction,
): OrderDto | null {
  if (action !== "accept" && action !== "issue") {
    return parseOrder(body);
  }

  const core = parseOrderCore(body);

  if (core === null) {
    return null;
  }

  // Ответ v2 не содержит полей v3; сохраняем их из отправленного заказа.
  return {
    ...core,
    customer: { ...core.customer, name: original.customerName },
    comment: original.comment,
    pickupSlot: original.pickupSlot,
    pickupMode: original.pickupMode,
    rejection: original.rejection,
  };
}

function commandBody(action: OrderAction, reason: string): unknown {
  if (action === "reject") {
    return { reason };
  }

  if (action === "ready") {
    return {};
  }

  return undefined;
}
