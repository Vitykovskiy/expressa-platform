import type { OrderNotificationsState } from "./order-notifications.store.types";

export const initialOrderNotificationsState: OrderNotificationsState = {
  accountId: null,
  accessToken: null,
  generation: 0,
  association: null,
  operation: null,
  enrollment: null,
  state: "checking",
  subscription: null,
  version: null,
};

export const orderNotificationsMessages = {
  blocked: "Разрешите уведомления в настройках устройства или браузера.",
  failedDisable:
    "Не удалось отключить уведомления на этом устройстве. Попробуйте ещё раз.",
  failedEnable: "Не удалось включить уведомления. Попробуйте ещё раз.",
} as const;
