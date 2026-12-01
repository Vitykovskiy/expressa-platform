import type { ApiClient } from "./client";

export type OrdersApi = {
  createOrder(
    accessToken: string,
    request: CreateOrderRequest,
    idempotencyKey: string,
  ): Promise<Order>;
};

export type CustomerOrdersApi = OrdersApi & {
  getActiveOrderCount(accessToken: string): Promise<number>;
  getOrder(accessToken: string, orderId: string): Promise<CustomerOrder>;
  listOrders(accessToken: string, cursor?: string): Promise<CustomerOrdersPage>;
};

export type OrdersApiClient = Pick<ApiClient, "request">;

export type CreateOrderRequest = {
  pickupSlotStart?: string;
  expectedTotal: number;
  items: CreateOrderItem[];
};

export type CreateOrderItem = {
  productId: string;
  priceChoiceId?: string;
  modifierOptionIds: string[];
  quantity: number;
};

export type OrderPickupSlot = {
  startsAt: string;
  endsAt: string;
};

export type OrderRejection = {
  reason: string;
  at: string;
  actorId: string;
};

export type OrderMetadata = {
  pickupSlot?: OrderPickupSlot | null;
  rejection?: OrderRejection | null;
};

export type Order = OrderMetadata & {
  id: string;
  number: string;
  stage: CustomerOrderStage;
  total: number;
  items: OrderItem[];
};

export type CustomerOrderStage =
  "CREATED" | "ACCEPTED" | "PREPARING" | "READY" | "ISSUED";

export type CustomerOrder = OrderMetadata & {
  createdAt: string;
  id: string;
  items: OrderItem[];
  number: string;
  stage: CustomerOrderStage;
  total: number;
};

export type CustomerOrdersPage = {
  nextCursor: string | null;
  orders: CustomerOrder[];
};

export type OrderItem = {
  productId: string;
  priceChoiceId: string | null;
  productName: string;
  portionLabel: string | null;
  quantity: number;
  unitTotal: number;
  lineTotal: number;
  modifiers: OrderModifier[];
};

export type OrderModifier = {
  modifierOptionId: string;
  modifierName: string;
  priceDelta: number;
};

export type CustomerOrderResponse = OrderMetadata & {
  createdAt: string;
  id: string;
  items: OrderItemResponse[];
  number: string;
  stage: CustomerOrderStage;
  total: number;
};

export type CustomerOrdersPageResponse = {
  nextCursor: string | null;
  orders: CustomerOrderResponse[];
};

export type CustomerActiveOrderCountResponse = { count: number };

export type OrderResponse = OrderMetadata & {
  id: string;
  number: string;
  stage: CustomerOrderStage;
  total: number;
  items: OrderItemResponse[];
};

export type OrderItemResponse = {
  productId: string;
  priceChoiceId: string | null;
  productName: string;
  portionLabel: string | null;
  quantity: number;
  unitTotal: number;
  lineTotal: number;
  modifiers: OrderModifierResponse[];
};

export type OrderModifierResponse = {
  modifierOptionId: string;
  modifierName: string;
  priceDelta: number;
};
