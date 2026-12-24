import {
  bearerHeaders,
  isArrayOf,
  isInteger,
  isNonNegativeInt32,
  isRecord,
  isUuid,
} from "./client";
import type { ApiRequestClient } from "./client.types";
import {
  customerOrderStages,
  ordersPaths,
  ordersStatuses,
  ordersTimestampPattern,
} from "./orders.api.constants";
import type {
  CustomerActiveOrderCountResponse,
  CustomerOrder,
  CustomerOrderResponse,
  CustomerOrdersApi,
  CustomerOrdersPage,
  CustomerOrdersPageResponse,
  Order,
  OrderItem,
  OrderItemResponse,
  OrderModifier,
  OrderModifierResponse,
  OrderPickupSlot,
  OrderRejection,
  OrderResponse,
} from "./orders.api.types";
import { pickupSlotDurationMs } from "./pickup-slots.api.constants";

export type {
  CreateOrderItem,
  CreateOrderRequest,
  Order,
  CustomerOrder,
  CustomerOrdersPage,
  OrderItem,
  OrdersApi,
} from "./orders.api.types";

export function createOrdersApi(client: ApiRequestClient): CustomerOrdersApi {
  return {
    async cancelOrder(accessToken, orderId): Promise<CustomerOrder> {
      const response = await client.request(
        ordersPaths.cancel(orderId),
        (value): value is CustomerOrderResponse =>
          isCustomerOrderResponse(value) &&
          value.id === orderId &&
          value.stage === "CREATED" &&
          value.rejection !== null,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearerHeaders(accessToken),
          method: "POST",
        },
      );

      return toCustomerOrder(response);
    },
    async listActiveOrders(accessToken, tracked) {
      const path =
        tracked.length === 0
          ? ordersPaths.active
          : `${ordersPaths.active}?tracked=${tracked.join(",")}`;
      const response = await client.request(
        path,
        (value): value is CustomerOrderResponse[] =>
          isArrayOf(value, isCustomerOrderResponse),
        {
          expectedStatus: ordersStatuses.success,
          headers: bearerHeaders(accessToken),
          method: "GET",
        },
      );

      return response.map(toCustomerOrder);
    },
    async getActiveOrderCount(accessToken): Promise<number> {
      const { count } = await client.request(
        ordersPaths.activeCount,
        isActiveOrderCountResponse,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearerHeaders(accessToken),
          method: "GET",
        },
      );

      return count;
    },
    async createOrder(accessToken, request, idempotencyKey): Promise<Order> {
      const response = await client.request(
        ordersPaths.collection,
        isOrderResponse,
        {
          body: request,
          expectedStatus: ordersStatuses.created,
          headers: {
            ...bearerHeaders(accessToken),
            "idempotency-key": idempotencyKey,
          },
          method: "POST",
        },
      );

      return toOrder(response);
    },
    async getOrder(accessToken, orderId): Promise<CustomerOrder> {
      const response = await client.request(
        ordersPaths.details(orderId),
        isCustomerOrderResponse,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearerHeaders(accessToken),
          method: "GET",
        },
      );

      return toCustomerOrder(response);
    },
    async listOrders(accessToken, cursor): Promise<CustomerOrdersPage> {
      const path =
        cursor === undefined
          ? ordersPaths.collection
          : `${ordersPaths.collection}?cursor=${encodeURIComponent(cursor)}`;
      const response = await client.request(
        path,
        isCustomerOrdersPageResponse,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearerHeaders(accessToken),
          method: "GET",
        },
      );

      return {
        nextCursor: response.nextCursor,
        orders: response.orders.map(toCustomerOrder),
      };
    },
  };
}

function isActiveOrderCountResponse(
  value: unknown,
): value is CustomerActiveOrderCountResponse {
  return isRecord(value) && isNonNegativeInt32(value.count);
}

function isOrderResponse(value: unknown): value is OrderResponse {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.number === "string" &&
    customerOrderStages.some((stage) => stage === value.stage) &&
    isNonNegativeInt32(value.total) &&
    isOrderMetadata(value) &&
    isArrayOf(value.items, isOrderItemResponse)
  );
}

function isCustomerOrdersPageResponse(
  value: unknown,
): value is CustomerOrdersPageResponse {
  return (
    isRecord(value) &&
    (value.nextCursor === null || typeof value.nextCursor === "string") &&
    isArrayOf(value.orders, isCustomerOrderResponse)
  );
}

function isCustomerOrderResponse(
  value: unknown,
): value is CustomerOrderResponse {
  return (
    isOrderResponse(value) &&
    "createdAt" in value &&
    typeof value.createdAt === "string" &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}

function isOrderMetadata(value: Record<string, unknown>): boolean {
  return (
    (value.comment == null || typeof value.comment === "string") &&
    (value.pickupSlot === null || isPickupSlot(value.pickupSlot)) &&
    (value.rejection === null ||
      (value.stage !== "ISSUED" && isRejection(value.rejection)))
  );
}

function isPickupSlot(value: unknown): value is OrderPickupSlot {
  return (
    isRecord(value) &&
    isTimestamp(value.startsAt) &&
    isTimestamp(value.endsAt) &&
    Date.parse(value.endsAt) - Date.parse(value.startsAt) ===
      pickupSlotDurationMs
  );
}

function isRejection(value: unknown): value is OrderRejection {
  return (
    isRecord(value) &&
    typeof value.reason === "string" &&
    value.reason.trim().length > 0 &&
    isTimestamp(value.at) &&
    isUuid(value.actorId)
  );
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !ordersTimestampPattern.test(value)) {
    return false;
  }

  const timestamp = Date.parse(value);

  return (
    !Number.isNaN(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19)
  );
}

function isOrderItemResponse(value: unknown): value is OrderItemResponse {
  return (
    isRecord(value) &&
    isUuid(value.productId) &&
    (value.priceChoiceId === null || isUuid(value.priceChoiceId)) &&
    typeof value.productName === "string" &&
    (value.portionLabel === null || typeof value.portionLabel === "string") &&
    isInteger(value.quantity) &&
    isNonNegativeInt32(value.unitTotal) &&
    isNonNegativeInt32(value.lineTotal) &&
    isArrayOf(value.modifiers, isOrderModifierResponse)
  );
}

function isOrderModifierResponse(
  value: unknown,
): value is OrderModifierResponse {
  return (
    isRecord(value) &&
    isUuid(value.modifierOptionId) &&
    typeof value.modifierName === "string" &&
    isNonNegativeInt32(value.priceDelta)
  );
}

function toOrder(response: OrderResponse): Order {
  return {
    id: response.id,
    number: response.number,
    stage: response.stage,
    total: response.total,
    items: response.items.map(toOrderItem),
    comment: response.comment ?? null,
    pickupSlot:
      response.pickupSlot === null ? null : { ...response.pickupSlot },
    rejection: response.rejection === null ? null : { ...response.rejection },
  };
}

function toCustomerOrder(response: CustomerOrderResponse): CustomerOrder {
  return {
    createdAt: response.createdAt,
    ...toOrder(response),
  };
}

function toOrderItem(response: OrderItemResponse): OrderItem {
  return {
    productId: response.productId,
    priceChoiceId: response.priceChoiceId,
    productName: response.productName,
    portionLabel: response.portionLabel,
    quantity: response.quantity,
    unitTotal: response.unitTotal,
    lineTotal: response.lineTotal,
    modifiers: response.modifiers.map(toOrderModifier),
  };
}

function toOrderModifier(response: OrderModifierResponse): OrderModifier {
  return {
    modifierOptionId: response.modifierOptionId,
    modifierName: response.modifierName,
    priceDelta: response.priceDelta,
  };
}
