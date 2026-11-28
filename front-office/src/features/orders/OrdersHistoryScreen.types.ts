import type { CustomerOrder } from "@/shared/api/orders.api";

export interface OrdersHistoryScreenProps {
  hasMore: boolean;
  loading: boolean;
  loadingMoreDisabled: boolean;
  orders: CustomerOrder[];
  pendingRepeatId: string | null;
  failedRepeatId: string | null;
}

export type OrdersHistoryScreenEmits = {
  continueShopping: [];
  loadMore: [];
  repeat: [orderId: string, trigger?: EventTarget | null];
};
