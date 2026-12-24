import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../platform/database/database.module";
import {
  createPoolProxy,
  DatabaseService,
} from "../platform/database/database.service";
import { PostgresPushSubscriptionRepository } from "./adapters/postgres-push-subscription.repository";
import { PushWorker } from "./adapters/push.worker";
import { PostgresOrderRemindersRepository } from "./adapters/postgres-order-reminders.repository";
import { OrderRemindersUseCase } from "./application/order-reminders.use-case";
import { OrderRemindersController } from "./transport/order-reminders.controller";
import { WebPushSender } from "./adapters/web-push.sender";
import { ManagePushSubscriptionUseCase } from "./application/manage-push-subscription.use-case";
import type { PushAssociationUnitOfWork } from "./application/push-association.types";
import { SendOrderPushUseCase } from "./application/send-order-push.use-case";
import type {
  PushSender,
  PushSubscriptionRepository,
} from "./application/push-notifications.types";
import { PushSubscriptionsController } from "./transport/push-subscriptions.controller";

export const pushSenderPort = Symbol("pushSenderPort");

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [PushSubscriptionsController, OrderRemindersController],
  providers: [
    PushWorker,
    {
      provide: OrderRemindersUseCase,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new OrderRemindersUseCase(
          new PostgresOrderRemindersRepository(createPoolProxy(database)),
        ),
    },
    {
      provide: PostgresPushSubscriptionRepository,
      inject: [DatabaseService],
      useFactory: (database: DatabaseService) =>
        new PostgresPushSubscriptionRepository({
          pool: createPoolProxy(database),
        }),
    },
    {
      provide: pushSenderPort,
      inject: [ConfigService],
      useFactory: (configuration: ConfigService) =>
        new WebPushSender({
          subject: configuration.getOrThrow<string>("VAPID_SUBJECT"),
          publicKey: configuration.getOrThrow<string>("VAPID_PUBLIC_KEY"),
          privateKey: configuration.getOrThrow<string>("VAPID_PRIVATE_KEY"),
        }),
    },
    {
      provide: ManagePushSubscriptionUseCase,
      inject: [PostgresPushSubscriptionRepository],
      useFactory: (repository: PushAssociationUnitOfWork) =>
        new ManagePushSubscriptionUseCase(repository),
    },
    {
      provide: SendOrderPushUseCase,
      inject: [PostgresPushSubscriptionRepository, pushSenderPort],
      useFactory: (
        repository: PushSubscriptionRepository,
        sender: PushSender,
      ) => new SendOrderPushUseCase(repository, sender),
    },
  ],
  exports: [SendOrderPushUseCase],
})
export class NotificationsModule {}
