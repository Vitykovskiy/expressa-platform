import type { OrderNotificationsDependencies } from "./order-notifications.store.types";

let dependencies: OrderNotificationsDependencies | undefined;

export function configureOrderNotificationsDependencies(
  next: OrderNotificationsDependencies,
): void {
  dependencies = next;
}

export function getOrderNotificationsDependencies(): OrderNotificationsDependencies {
  if (dependencies === undefined) {
    throw new Error("Notification dependencies are not configured.");
  }

  return dependencies;
}
