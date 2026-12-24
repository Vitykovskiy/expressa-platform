import type { CustomerOrder } from "@/shared/api/orders.api";
import type { OrderCardEmits } from "./OrderCard.types";

export interface OrdersHistoryScreenProps {
  customerId: string | null;
  hasMore: boolean;
  loading: boolean;
  initialLoadFailed: boolean;
  loadingMoreDisabled: boolean;
  orders: CustomerOrder[];
  pendingRepeatId: string | null;
  failedRepeatId: string | null;
  unconfirmedCancellations?: ReadonlySet<string>;
}

export type OrdersHistoryScreenEmits = {
  cancel: OrderCardEmits["cancel"];
  continueShopping: [];
  loadMore: [];
  refresh: [];
  repeat: [orderId: string, trigger?: EventTarget | null];
};
