import type { ActiveCustomerOrdersReader } from "./order-lifecycle.types";

export class GetActiveOrderCountUseCase {
  constructor(private readonly reader: ActiveCustomerOrdersReader) {}

  execute(customerId: string): Promise<number> {
    return this.reader.countActiveForCustomer(customerId);
  }
}
