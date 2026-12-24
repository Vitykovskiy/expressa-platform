import type { AccessTokenSource } from "../../shared/api/request.types";

export type OrderStage =
  "CREATED" | "ACCEPTED" | "PREPARING" | "READY" | "ISSUED";
export type OrdersView = "all" | "new" | "confirmed" | "ready";
export type OrderFilter = OrdersView | "active" | "completed" | "attention";
export type OrderAction = "accept" | "ready" | "reject" | "issue";
export type OrderPickupMode = "scheduled" | "asap";

export interface OrdersContext {
  readonly identityId: string;
  readonly accessToken: AccessTokenSource;
}

export type QueueReadMode = "foreground" | "manual" | "poll" | "recover-dialog";

export interface OrderDetailRead {
  readonly orderId: string;
  readonly controller: AbortController;
}

export interface OrderSnapshotModifier {
  readonly modifierName: string;
  readonly priceDelta: number;
}

export interface OrderSnapshotItem {
  readonly productName: string;
  readonly portionLabel: string | null;
  readonly quantity: number;
  readonly lineTotal: number;
  readonly modifiers: readonly OrderSnapshotModifier[];
}

export interface OrderHistoryEvent {
  readonly actorId: string;
  readonly actorName: string | null;
  readonly occurredAt: string;
  readonly to: OrderStage;
}

export interface OrderCoreDto {
  readonly id: string;
  readonly number: string;
  readonly createdAt: string;
  readonly total: number;
  readonly stage: OrderStage;
  readonly customer: { readonly id: string; readonly phoneE164: string };
  readonly snapshot: readonly OrderSnapshotItem[];
  readonly events: readonly OrderHistoryEvent[];
}

export interface OrderDto extends OrderCoreDto {
  readonly customer: OrderCoreDto["customer"] & {
    readonly name: string | null;
  };
  readonly comment: string | null;
  readonly pickupSlot: {
    readonly startsAt: string;
    readonly endsAt: string;
  } | null;
  readonly pickupMode: OrderPickupMode | null;
  readonly rejection: {
    readonly reason: string;
    readonly at: string;
  } | null;
}

export interface OrderRecord {
  readonly id: string;
  readonly number: string;
  readonly createdAt: string;
  readonly total: number;
  readonly stage: OrderStage;
  readonly customerId: string;
  readonly customerName: string | null;
  readonly customerPhone: string;
  readonly items: readonly OrderSnapshotItem[];
  readonly events: readonly OrderHistoryEvent[];
  readonly comment: string | null;
  readonly pickupSlot: OrderDto["pickupSlot"];
  readonly pickupMode: OrderDto["pickupMode"];
  readonly rejection: OrderDto["rejection"];
}

export interface OrdersQuery {
  readonly date?: string | null;
  readonly number: string | null;
  readonly stage: OrderStage | null;
  readonly view: OrdersView;
}

export type OrdersIntent =
  | {
      readonly kind: "valid";
      readonly attention?: boolean;
      readonly number: string | null;
      readonly stage: OrderStage | null;
      readonly orderId: string | null;
    }
  | { readonly kind: "invalid" };

export type OrderReadOutcome =
  | { readonly kind: "loaded"; readonly order: OrderDto }
  | { readonly kind: "failed" | "cancelled" | "session-expired" | "not-found" };

export type OrdersReadOutcome =
  | { readonly kind: "loaded"; readonly orders: readonly OrderDto[] }
  | { readonly kind: "failed" | "cancelled" | "session-expired" };

export type OrderCommandOutcome =
  | { readonly kind: "confirmed"; readonly order: OrderDto }
  | {
      readonly kind: "conflict" | "not-found" | "failed" | "session-expired";
    };

export interface OrderDialog {
  readonly selectionChanged: boolean;
  readonly needsRefresh: boolean;
  readonly orderId: string;
  readonly mode: "reject" | "issue";
  readonly reason: string;
  readonly order: OrderRecord | null;
}

export interface OrderNavigationRequest {
  readonly attention?: boolean;
  readonly number: string | null;
  readonly stage: OrderStage | null;
  readonly orderId: string | null;
}
