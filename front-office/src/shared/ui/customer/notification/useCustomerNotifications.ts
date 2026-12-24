import { computed, inject, provide, readonly, shallowRef } from "vue";
import type { Ref } from "vue";
import { customerNotificationsKey } from "./customer-notifications.constants";
import type { CustomerNotification } from "./UiNotification.types";

export function provideCustomerNotifications(
  suppressInvitations: Readonly<Ref<boolean>>,
) {
  const current = shallowRef<CustomerNotification | null>(null);
  let nextId = 0;

  function notifyError(message: string): void {
    current.value = { id: ++nextId, message };
  }

  provide(customerNotificationsKey, {
    notifyError,
    suppressInvitations: computed(
      () => suppressInvitations.value || current.value !== null,
    ),
  });

  function dismiss(): void {
    current.value = null;
  }

  return { current: readonly(current), dismiss, notifyError };
}

export function useCustomerNotifications() {
  return inject(customerNotificationsKey, {
    notifyError: () => undefined,
    suppressInvitations: readonly(shallowRef(false)),
  });
}
