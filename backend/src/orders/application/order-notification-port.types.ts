export const orderNotificationPort = Symbol("orderNotificationPort");

export interface OrderNotificationPort {
  execute(orderId: string): Promise<void>;
}
