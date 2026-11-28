import type { CustomerOrder } from "@/shared/api/orders.api";

export interface OrderCardProps {
  order: CustomerOrder;
  stageLabel: string;
  repeatDisabled?: boolean;
  repeatFailed?: boolean;
  repeatPending?: boolean;
}

export type OrderCardEmits = {
  repeat: [orderId: string, trigger?: EventTarget | null];
};
