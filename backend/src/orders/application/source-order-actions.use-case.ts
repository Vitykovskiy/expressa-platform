import { sendOrderNotification } from "./send-order-notification";
import type { OrderNotificationPort } from "./order-notification-port.types";
import type { OrderMetricsPort } from "./order-metrics.types";
import type {
  SourceOrderCommand,
  SourceOrderUnitOfWork,
} from "./source-order-actions.types";
import type { OrderDetails } from "../domain/order-lifecycle.types";

export class SourceOrderActionsUseCase {
  constructor(
    private readonly unitOfWork: SourceOrderUnitOfWork,
    private readonly push: OrderNotificationPort,
    private readonly metrics: OrderMetricsPort,
  ) {}

  async execute(command: SourceOrderCommand): Promise<OrderDetails> {
    const order = await this.unitOfWork.applySourceAction(command);

    if (command.action === "ready") {
      this.metrics.recordOrderTransition("READY");
    }

    sendOrderNotification(this.push, order.id);

    return order;
  }
}
