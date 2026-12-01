import {
  customerOrderStages,
  ordersPaths,
  ordersPickupSlotDurationMs,
  ordersStatuses,
  ordersTimestampPattern,
  ordersUuidPattern,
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
  OrderMetadata,
  OrderPickupSlot,
  OrderRejection,
  OrderResponse,
  OrdersApiClient,
} from "./orders.api.types";

export type {
  CreateOrderItem,
  CreateOrderRequest,
  Order,
  CustomerOrder,
  CustomerOrdersPage,
  OrderItem,
  OrderModifier,
  OrdersApi,
} from "./orders.api.types";

export function createOrdersApi(client: OrdersApiClient): CustomerOrdersApi {
  return {
    async getActiveOrderCount(accessToken): Promise<number> {
      const { count } = await client.request(
        ordersPaths.activeCount,
        isActiveOrderCountResponse,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearer(accessToken),
          method: "GET",
        },
      );

      return count;
    },
    async createOrder(accessToken, request, idempotencyKey): Promise<Order> {
      const response = await client.request(
        ordersPaths.create,
        isOrderResponse,
        {
          body: request,
          expectedStatus: ordersStatuses.created,
          headers: {
            authorization: `Bearer ${accessToken}`,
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
          headers: bearer(accessToken),
          method: "GET",
        },
      );

      return toCustomerOrder(response);
    },
    async listOrders(accessToken, cursor): Promise<CustomerOrdersPage> {
      const path =
        cursor === undefined
          ? ordersPaths.list
          : `${ordersPaths.list}?cursor=${encodeURIComponent(cursor)}`;
      const response = await client.request(
        path,
        isCustomerOrdersPageResponse,
        {
          expectedStatus: ordersStatuses.success,
          headers: bearer(accessToken),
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

function bearer(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` };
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
    (!("pickupSlot" in value) ||
      value.pickupSlot === null ||
      isPickupSlot(value.pickupSlot)) &&
    (!("rejection" in value) ||
      value.rejection === null ||
      (value.stage === "CREATED" && isRejection(value.rejection)))
  );
}

function isPickupSlot(value: unknown): value is OrderPickupSlot {
  return (
    isRecord(value) &&
    isTimestamp(value.startsAt) &&
    isTimestamp(value.endsAt) &&
    Date.parse(value.endsAt) - Date.parse(value.startsAt) ===
      ordersPickupSlotDurationMs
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
    ...toOrderMetadata(response),
  };
}

function toCustomerOrder(response: CustomerOrderResponse): CustomerOrder {
  return {
    createdAt: response.createdAt,
    id: response.id,
    items: response.items.map(toOrderItem),
    number: response.number,
    stage: response.stage,
    total: response.total,
    ...toOrderMetadata(response),
  };
}

function toOrderMetadata(response: OrderMetadata): OrderMetadata {
  return {
    ...(response.pickupSlot === undefined
      ? {}
      : {
          pickupSlot:
            response.pickupSlot === null ? null : { ...response.pickupSlot },
        }),
    ...(response.rejection === undefined
      ? {}
      : {
          rejection:
            response.rejection === null ? null : { ...response.rejection },
        }),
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

function isArrayOf<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(predicate);
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isNonNegativeInt32(value: unknown): value is number {
  return isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && ordersUuidPattern.test(value);
}
