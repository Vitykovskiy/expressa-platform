import type { OrderNotificationPort } from "./order-notification-port.types";

export function sendOrderNotification(
  push: OrderNotificationPort,
  orderId: string,
): void {
  // Задания уже записаны вместе с заказом. При сбое их подберёт фоновый обработчик.
  void push.execute(orderId).catch(() => undefined);
}
