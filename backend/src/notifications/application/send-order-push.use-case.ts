import type {
  OrderPush,
  PushDeliveryResult,
  PushJob,
  PushNotification,
  PushSender,
  PushSubscriptionRepository,
} from "./push-notifications.types";

import { pickupTime, retryDelaysSeconds } from "./send-order-push.constants";

export class SendOrderPushUseCase {
  constructor(
    private readonly repository: PushSubscriptionRepository,
    private readonly sender: PushSender,
  ) {}

  async execute(order?: OrderPush): Promise<void> {
    const jobs = await this.repository.claimDue(order?.orderId);
    const batches = new Map<string, PushJob[]>();

    for (const job of jobs) {
      const delivery = job.delivery;
      const key = delivery?.order.reminder
        ? `staff:${delivery.subscription.id}:${delivery.subscription.associationVersion}:${delivery.order.reminder}:${delivery.order.pickupAt?.getTime() ?? "asap"}`
        : job.id;
      const batch = batches.get(key) ?? [];

      batch.push(job);
      batches.set(key, batch);
    }

    await Promise.all(
      [...batches.values()].map((batch) => this.deliver(batch)),
    );
  }

  private async deliver(jobs: PushJob[]): Promise<void> {
    const first = jobs[0]?.delivery;

    if (!first) {
      await Promise.all(jobs.map((job) => this.repository.finish(job)));

      return;
    }

    const { subscription, order } = first;
    let delivery: PushDeliveryResult;

    try {
      const notification =
        jobs.length === 1
          ? toNotification(order)
          : {
              title: order.pickupAt
                ? `Выдача с ${pickupTime.format(order.pickupAt)}`
                : "Проверьте заказы",
              body: `Требуют внимания: ${jobs.length}`,
              attention: true,
              orderId: order.orderId,
              expiresAt: Math.min(
                ...jobs.map(
                  (job) =>
                    job.delivery?.order.expiresAt?.getTime() ?? Date.now(),
                ),
              ),
            };

      delivery = await this.sender.send(subscription, notification);
    } catch {
      await Promise.all(
        jobs.map((job) =>
          this.repository.fail(job, retryDelaysSeconds[job.attempt - 1]),
        ),
      );

      return;
    }

    if (delivery === "rejected") {
      await Promise.all(jobs.map((job) => this.repository.fail(job)));

      return;
    }

    if (delivery === "subscription-gone") {
      await this.repository.deleteSnapshot(subscription);
    }

    await Promise.all(jobs.map((job) => this.repository.finish(job)));
  }
}

function toNotification(order: OrderPush): PushNotification {
  if (order.recipient === "staff") {
    return staffNotification(order);
  }

  if (order.stage === "REJECTED") {
    if (
      typeof order.rejectionReason !== "string" ||
      order.rejectionReason.trim() === ""
    ) {
      throw new Error("Missing rejection notification reason");
    }

    return {
      title: `Заказ ${order.number}`,
      body: `Заказ отменён: ${order.rejectionReason}`,
      orderId: order.orderId,
    };
  }

  let body = "Заказ выдан";

  if (order.stage === "ACCEPTED") {
    body = "Заказ принят";
  } else if (order.stage === "READY") {
    body = "Заказ готов";
  }

  return { title: `Заказ ${order.number}`, body, orderId: order.orderId };
}

function staffNotification(order: OrderPush): PushNotification {
  const base = {
    orderId: order.orderId,
    expiresAt: order.expiresAt?.getTime(),
  };
  const number = `№ ${order.number.slice(-3)}`;
  const timing = order.pickupAt
    ? `Выдача с ${pickupTime.format(order.pickupAt)}`
    : "В порядке очереди";
  const elapsed = `С оформления прошло ${order.waitMinutes ?? 0} мин`;

  if (!order.reminder) {
    return {
      ...base,
      title: "Новый заказ",
      body: order.pickupAt
        ? `Заказ ${number}. ${timing}`
        : `Заказ ${order.number} ожидает принятия`,
    };
  }

  if (order.stage === "CREATED") {
    return {
      ...base,
      title:
        order.reminder === "unconfirmed"
          ? `Заказ ${number} не подтверждён`
          : `Подтвердите заказ ${number}`,
      body:
        order.reminder === "unconfirmed" && !order.pickupAt ? elapsed : timing,
    };
  }

  return {
    ...base,
    title:
      order.reminder === "upcoming"
        ? `Скоро выдача заказа ${number}`
        : `Проверьте заказ ${number}`,
    body: order.pickupAt ? timing : elapsed,
  };
}
