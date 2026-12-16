import type {
  ActiveCustomerOrdersReader,
  OrderReadRepository,
  OrderTransitionUnitOfWork,
} from "../application/order-lifecycle.types";
import type { SourceOrderUnitOfWork } from "../application/source-order-actions.types";
import type { CustomerOrderCancellation } from "../application/cancel-customer-order.types";
import type {
  OrderQueueItem,
  OrderStage,
} from "../domain/order-lifecycle.types";
import type { SourceOrderAction } from "../domain/source-order-policy.types";

import type { Pool, PoolClient } from "pg";

export type PostgresOrderLifecycleDependencies = { pool: Pool };
export type TransactionClient = PoolClient;

export type Queryable = Pick<TransactionClient, "query">;

export type OrderPorts = OrderReadRepository &
  OrderTransitionUnitOfWork &
  SourceOrderUnitOfWork &
  CustomerOrderCancellation &
  ActiveCustomerOrdersReader;

export type OrderActionAudit = {
  actorId: string;
  orderId: string;
  action: SourceOrderAction | "customer_cancel";
  previousStage: OrderStage;
  order: Pick<OrderQueueItem, "stage" | "rejection">;
  requestId: string;
  occurredAt: Date;
};
