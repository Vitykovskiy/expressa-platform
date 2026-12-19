import type { CartItem } from "@/entities/customer/model/customer.types";
import type { CreateOrderRequest, OrdersApi } from "@/shared/api/orders.api";

export type CheckoutStatus =
  "idle" | "submitting" | "reconfirmation-required" | "succeeded" | "error";

export type CheckoutErrorCode =
  | "INVALID_CART"
  | "NETWORK_ERROR"
  | "ORDER_TOTAL_CHANGED"
  | "MENU_ITEM_UNAVAILABLE"
  | "ORDER_INTAKE_CLOSED"
  | "ORDER_CAPACITY_UNAVAILABLE"
  | "CUSTOMER_ORDER_BLOCKED"
  | "PICKUP_SLOT_UNAVAILABLE"
  | "UNKNOWN_ERROR";

export type CheckoutAttempt = {
  customerId: string;
  cartSnapshot: string;
  cartItemIdsByAddressableId: Record<string, string[]>;
  idempotencyKey: string;
  request: CreateOrderRequest;
};

export type ConfirmedPurchase = Pick<
  CheckoutAttempt,
  "customerId" | "cartSnapshot" | "idempotencyKey"
> & {
  orderId: string;
};

export type StoredCheckoutAttempt = {
  comment?: string;
  customerId: string;
  cartFingerprint: string;
  idempotencyKey: string;
  expectedTotal: number;
  pickupSlotStart?: string;
};

export type CheckoutState = {
  hasConfirmedPurchaseInDocument: boolean;
  rejectedPickupSlotStart: string | null;
  attempt: CheckoutAttempt | null;
  errorCode: CheckoutErrorCode | null;
  errorMessage: string | null;
  confirmedPurchase: ConfirmedPurchase | null;
  reconfirmedTotal: number | null;
  sessionRefreshRequired: boolean;
  status: CheckoutStatus;
  submitPromise: Promise<void> | null;
  unavailableCartItemIds: string[];
};

export type CheckoutStoreDependencies = {
  createIdempotencyKey(): string;
  ordersApi: OrdersApi;
};

export type CheckoutSubmission = {
  comment?: string;
  customerId: string;
  pickupSlotStart?: string;
  accessToken: string;
  cartItems: readonly CartItem[];
};
