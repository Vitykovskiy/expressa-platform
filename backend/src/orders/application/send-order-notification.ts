import type {
  OrderNotificationCommand,
  OrderNotificationPort,
} from "./order-notification-port.types";

export function sendOrderNotification(
  push: OrderNotificationPort,
  notification: OrderNotificationCommand,
): void {
  // Заказ уже сохранён. Сбой фоновой доставки не меняет результат операции.
  void push.execute(notification).catch(() => undefined);
}
