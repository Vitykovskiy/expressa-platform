import type { CustomerOrder } from "@/shared/api/orders.api";

export interface OrderCardProps {
  order: CustomerOrder;
  stageLabel: string;
  customerId?: string | null;
  cancelDisabled?: boolean;
  repeatDisabled?: boolean;
  repeatFailed?: boolean;
  repeatPending?: boolean;
}

export type OrderCardEmits = {
  cancel: [orderId: string, trigger: HTMLElement, fallback: HTMLElement | null];
  repeat: [orderId: string, trigger?: EventTarget | null];
};
