import type { InjectionKey } from "vue";
import type { CustomerNotifications } from "./UiNotification.types";

export const customerNotificationsKey: InjectionKey<CustomerNotifications> =
  Symbol("CustomerNotifications");
