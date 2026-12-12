import type { CustomerOrder } from "./order-lifecycle.types";

export type CancelCustomerOrderCommand = {
  customerId: string;
  orderId: string;
  occurredAt: Date;
  requestId: string;
};

export interface CustomerOrderCancellation {
  cancelCustomerOrder(
    command: CancelCustomerOrderCommand,
  ): Promise<CustomerOrder>;
}
