import type {
  CancelCustomerOrderCommand,
  CustomerOrderCancellation,
} from "./cancel-customer-order.types";
import type { CustomerOrder } from "./order-lifecycle.types";

export class CancelCustomerOrderUseCase {
  constructor(private readonly cancellation: CustomerOrderCancellation) {}

  execute(command: CancelCustomerOrderCommand): Promise<CustomerOrder> {
    return this.cancellation.cancelCustomerOrder(command);
  }
}
