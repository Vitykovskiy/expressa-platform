import { GetPickupSlotsUseCase } from "./application/get-pickup-slots.use-case";
import type { PickupSlotsReader } from "./application/pickup-slots.types";
import { SourceOrderActionsUseCase } from "./application/source-order-actions.use-case";
import type { SourceOrderUnitOfWork } from "./application/source-order-actions.types";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../platform/database/database.module";
import {
  createPoolProxy,
  DatabaseService,
} from "../platform/database/database.service";
import { ObservabilityMetrics } from "../platform/observability/observability-metrics.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { SendOrderPushUseCase } from "../notifications/application/send-order-push.use-case";
import { PostgresOrderUnitOfWork } from "./adapters/postgres-order-unit-of-work";
import { PostgresOrderLifecycleRepository } from "./adapters/postgres-order-lifecycle.repository";
import { CreateOrderUseCase } from "./application/create-order.use-case";
import { CancelCustomerOrderUseCase } from "./application/cancel-customer-order.use-case";
import type { CustomerOrderCancellation } from "./application/cancel-customer-order.types";
import {
  orderNotificationPort,
  type OrderNotificationPort,
} from "./application/order-notification-port.types";
import type { OrderUnitOfWork } from "./application/order-unit-of-work.types";
import { GetOrdersUseCase } from "./application/get-orders.use-case";
import { GetActiveOrderCountUseCase } from "./application/get-active-order-count.use-case";
import { TransitionOrderUseCase } from "./application/transition-order.use-case";
import type { OrderMetricsPort } from "./application/order-metrics.types";
import type {
  ActiveCustomerOrdersReader,
  OrderReadRepository,
  OrderTransitionUnitOfWork,
} from "./application/order-lifecycle.types";
import {
  orderMetricsPort,
  orderReadRepositoryPort,
  orderTransitionUnitOfWorkPort,
  orderUnitOfWorkPort,
} from "./orders.module.constants";
import { BackofficeOrdersController } from "./transport/backoffice-orders.controller";
import { OrdersV3Controller } from "./transport/orders-v3.controller";
import { BackofficeOrdersV3Controller } from "./transport/backoffice-orders-v3.controller";

@Module({
  imports: [AuthModule, DatabaseModule, NotificationsModule],
  controllers: [
    BackofficeOrdersController,
    OrdersV3Controller,
    BackofficeOrdersV3Controller,
  ],
  providers: [
    {
      provide: GetPickupSlotsUseCase,
      inject: [orderUnitOfWorkPort],
      useFactory: (reader: PickupSlotsReader) =>
        new GetPickupSlotsUseCase(reader),
    },
    {
      provide: SourceOrderActionsUseCase,
      inject: [
        PostgresOrderLifecycleRepository,
        orderNotificationPort,
        orderMetricsPort,
      ],
      useFactory: (
        unitOfWork: SourceOrderUnitOfWork,
        push: OrderNotificationPort,
        metrics: OrderMetricsPort,
      ) => new SourceOrderActionsUseCase(unitOfWork, push, metrics),
    },
    {
      provide: orderUnitOfWorkPort,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new PostgresOrderUnitOfWork({ pool: createPoolProxy(database) }),
    },
    {
      provide: CreateOrderUseCase,
      inject: [orderUnitOfWorkPort, orderNotificationPort, orderMetricsPort],
      useFactory: (
        unitOfWork: OrderUnitOfWork,
        push: OrderNotificationPort,
        metrics: OrderMetricsPort,
      ) => new CreateOrderUseCase(unitOfWork, push, metrics),
    },
    { provide: orderNotificationPort, useExisting: SendOrderPushUseCase },
    {
      provide: orderMetricsPort,
      useFactory: (): OrderMetricsPort => ({
        recordOrderCreated: () => ObservabilityMetrics.recordOrderCreated(),
        recordOrderTransition: (stage) =>
          ObservabilityMetrics.recordOrderTransition(stage),
      }),
    },
    {
      provide: PostgresOrderLifecycleRepository,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new PostgresOrderLifecycleRepository({
          pool: createPoolProxy(database),
        }),
    },
    {
      provide: orderReadRepositoryPort,
      inject: [PostgresOrderLifecycleRepository],
      useFactory: (repository: PostgresOrderLifecycleRepository) => repository,
    },
    {
      provide: orderTransitionUnitOfWorkPort,
      inject: [PostgresOrderLifecycleRepository],
      useFactory: (repository: PostgresOrderLifecycleRepository) => repository,
    },
    {
      provide: GetOrdersUseCase,
      inject: [orderReadRepositoryPort],
      useFactory: (repository: OrderReadRepository) =>
        new GetOrdersUseCase(repository),
    },
    {
      provide: GetActiveOrderCountUseCase,
      inject: [PostgresOrderLifecycleRepository],
      useFactory: (reader: ActiveCustomerOrdersReader) =>
        new GetActiveOrderCountUseCase(reader),
    },
    {
      provide: CancelCustomerOrderUseCase,
      inject: [PostgresOrderLifecycleRepository],
      useFactory: (cancellation: CustomerOrderCancellation) =>
        new CancelCustomerOrderUseCase(cancellation),
    },
    {
      provide: TransitionOrderUseCase,
      inject: [
        orderTransitionUnitOfWorkPort,
        orderNotificationPort,
        orderMetricsPort,
      ],
      useFactory: (
        unitOfWork: OrderTransitionUnitOfWork,
        push: OrderNotificationPort,
        metrics: OrderMetricsPort,
      ) => new TransitionOrderUseCase(unitOfWork, push, metrics),
    },
  ],
})
export class OrdersModule {}
