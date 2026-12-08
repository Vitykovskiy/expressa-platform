import type { OrderCardModel } from "./OrderCard.types";

export interface OrdersQueueProps {
  readonly orders: readonly OrderCardModel[];
  readonly disabled: boolean;
  readonly pendingOrderId: string | null;
  readonly linkedOrderId: string | null;
}
