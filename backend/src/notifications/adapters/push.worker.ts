import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { reminderPollMs } from "../domain/order-reminders.constants";
import { SendOrderPushUseCase } from "../application/send-order-push.use-case";
import { OrderRemindersUseCase } from "../application/order-reminders.use-case";

@Injectable()
export class PushWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private pending: Promise<void> | null = null;

  private nextSchedule = 0;

  constructor(
    private readonly push: SendOrderPushUseCase,
    private readonly reminders: OrderRemindersUseCase,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => this.drain(), 1_000);
    this.timer.unref();
    this.drain();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.pending;
  }

  private drain(): void {
    if (this.pending !== null) {
      return;
    }

    this.pending = this.processQueue()
      .catch(() =>
        Logger.error(
          "Не удалось обработать очередь push-уведомлений",
          PushWorker.name,
        ),
      )
      .finally(() => {
        this.pending = null;
      });
  }

  private async processQueue(): Promise<void> {
    if (Date.now() >= this.nextSchedule) {
      this.nextSchedule = Date.now() + reminderPollMs;
      await this.reminders
        .schedule()
        .catch(() =>
          Logger.error(
            "Не удалось запланировать напоминания о заказах",
            PushWorker.name,
          ),
        );
    }

    await this.push.execute();
  }
}
