import { computed, inject, provide, readonly, shallowRef } from "vue";
import type { Ref } from "vue";
import { customerNotificationsKey } from "./customer-notifications.constants";
import type {
  CustomerNotification,
  UiNotificationVariant,
} from "./UiNotification.types";

export function provideCustomerNotifications(
  suppressInvitations: Readonly<Ref<boolean>>,
) {
  const current = shallowRef<CustomerNotification | null>(null);
  let nextId = 0;

  function notify(
    message: string,
    variant: UiNotificationVariant = "error",
  ): void {
    current.value = { id: ++nextId, message, variant };
  }

  provide(customerNotificationsKey, {
    notify,
    suppressInvitations: computed(
      () => suppressInvitations.value || current.value !== null,
    ),
  });

  function dismiss(): void {
    current.value = null;
  }

  return { current: readonly(current), dismiss, notify };
}

export function useCustomerNotifications() {
  return inject(customerNotificationsKey, {
    notify: () => undefined,
    suppressInvitations: readonly(shallowRef(false)),
  });
}
