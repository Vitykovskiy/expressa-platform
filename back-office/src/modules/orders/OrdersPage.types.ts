import type { OperationsReadFailure } from "../../shared/ui/operations/OperationsScreenState.types";
import type {
  OrderCardEmits,
  OrderCardModel,
} from "./components/OrderCard.types";

import type { OrderFilter } from "./orders.types";

export interface OrdersPageProps {
  readonly orders: readonly OrderCardModel[];
  readonly filter: OrderFilter;
  readonly page: number;
  readonly pageCount: number;
  readonly today: string;
  readonly selectedDate: string;
  readonly numberSearch: string | null;
  readonly phase: "loading" | "ready" | "error";
  readonly foregroundLoading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly invalidAddress: boolean;
  readonly dialogSuspended: boolean;
  readonly commandsDisabled: boolean;
  readonly pendingOrderId: string | null;
  readonly selectedOrderId: string | null;
  readonly selectedOrder: OrderCardModel | null;
}

export interface OrdersPageEmits extends OrderCardEmits {
  selectFilter: [filter: OrderFilter];
  selectPage: [page: number];
  selectDate: [date: string | null];
  refresh: [];
  returnToQueue: [];
}

export interface OrdersPageHandle {
  captureScroll(): number;
  restoreScroll(position: number): void;
  focusHeading(): void;
  revealOrder(orderId: string): boolean;
}

export interface OrdersPageSlots {
  details?: () => unknown;
}
