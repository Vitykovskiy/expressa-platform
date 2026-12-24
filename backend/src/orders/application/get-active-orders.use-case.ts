import type {
  ActiveCustomerOrdersReader,
  CustomerOrder,
} from "./order-lifecycle.types";

export class GetActiveOrdersUseCase {
  constructor(private readonly reader: ActiveCustomerOrdersReader) {}

  list(
    customerId: string,
    tracked: readonly string[],
  ): Promise<readonly CustomerOrder[]> {
    return this.reader.listActiveForCustomer(customerId, tracked);
  }

  count(customerId: string): Promise<number> {
    return this.reader.countActiveForCustomer(customerId);
  }
}
