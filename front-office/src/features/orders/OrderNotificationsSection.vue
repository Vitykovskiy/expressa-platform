<template>
  <aside
    v-if="visible"
    ref="section"
    class="order-notifications"
    :aria-label="orderNotificationsInvitationMessage"
  >
    <ui-btn
      class="order-notifications__primary"
      type="button"
      :loading="notifications.operation !== null"
      @click="enable"
    >
      <Bell :size="18" aria-hidden="true" />
      Включить уведомления
    </ui-btn>
    <ui-btn
      class="order-notifications__dismiss"
      type="button"
      aria-label="Не сейчас"
      :disabled="notifications.operation !== null"
      @click="dismiss"
    >
      <X :size="19" aria-hidden="true" />
    </ui-btn>
  </aside>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

import {
  hasNotificationInvitationChoice,
  rememberNotificationInvitationChoice,
} from "@/entities/customer/model/notification-invitation";
import { useOrderNotificationsStore } from "@/entities/customer/model/order-notifications.store";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import { Bell, X } from "lucide-vue-next";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { orderNotificationsMessages } from "@/entities/customer/model/order-notifications.store.constants";
import { orderNotificationsInvitationMessage } from "./OrderNotificationsSection.constants";
import type { OrderNotificationsSectionProps } from "./OrderNotificationsSection.types";

const props = defineProps<OrderNotificationsSectionProps>();
const notifications = useOrderNotificationsStore();
const { notifyError, suppressInvitations } = useCustomerNotifications();
const section = ref<HTMLElement | null>(null);
const dismissed = ref(false);
const exposureRecordedThisVisit = ref(false);
const storageUnavailable = ref(false);
let observer: IntersectionObserver | null = null;
let observationGeneration = 0;
let observationDisposed = false;

const visible = computed(
  () =>
    props.eligible &&
    !suppressInvitations.value &&
    props.accountId !== null &&
    !dismissed.value &&
    !storageUnavailable.value &&
    notifications.enrollment !== null &&
    (notifications.state === "off_current" ||
      notifications.state === "other_account" ||
      notifications.state === "failed_enable") &&
    (!hasNotificationInvitationChoice(props.accountId) ||
      exposureRecordedThisVisit.value),
);

onMounted(() => {
  void notifications.inspect();
  void observeExposure();
});
onBeforeUnmount(() => {
  observationDisposed = true;
  stopObserving();
});
watch(visible, (isVisible) => {
  if (isVisible) {
    void observeExposure();
  } else {
    stopObserving();
  }
});
watch(
  () => props.accountId,
  () => {
    stopObserving();
    dismissed.value = false;
    exposureRecordedThisVisit.value = false;
    storageUnavailable.value = false;
    void observeExposure();
  },
);

function stopObserving(): void {
  observationGeneration += 1;
  observer?.disconnect();
}

async function observeExposure(): Promise<void> {
  const accountId = props.accountId;
  const generation = observationGeneration;
  const isCurrent = () =>
    !observationDisposed &&
    generation === observationGeneration &&
    accountId === props.accountId;

  await nextTick();
  if (!isCurrent()) {
    return;
  }

  observer?.disconnect();
  const target = section.value;

  if (target === null || accountId === null) {
    return;
  }

  observer = new IntersectionObserver((entries) => {
    if (!isCurrent() || target !== section.value || !visible.value) {
      return;
    }

    if (
      document.hidden ||
      !entries.some((entry) => entry.target === target && entry.isIntersecting)
    ) {
      return;
    }

    if (exposureRecordedThisVisit.value) {
      return;
    }

    if (!rememberNotificationInvitationChoice(accountId)) {
      storageUnavailable.value = true;
      observer?.disconnect();

      return;
    }

    exposureRecordedThisVisit.value = true;
    observer?.disconnect();
  });
  observer.observe(target);
}

async function enable(): Promise<void> {
  exposureRecordedThisVisit.value = true;
  rememberChoice();
  await notifications.enable();

  if (notifications.state === "denied") {
    notifyError(orderNotificationsMessages.blocked);
  } else if (notifications.state === "failed_enable") {
    notifyError(orderNotificationsMessages.failedEnable);
  }
}

function dismiss(): void {
  rememberChoice();
  dismissed.value = true;
  props.returnFocusTo?.focus({ preventScroll: true });
}

function rememberChoice(): void {
  if (props.accountId !== null) {
    rememberNotificationInvitationChoice(props.accountId);
  }
}
</script>

<style scoped lang="scss">
.order-notifications {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px;
  gap: var(--customer-space-3);
}
.order-notifications .ui-btn {
  border-radius: var(--customer-radius-md);
  min-height: 44px;
}
.order-notifications__primary {
  gap: var(--customer-space-5);
  padding: var(--customer-space-3) var(--customer-space-5);
  background: var(--customer-color-info-surface);
  color: var(--customer-background);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
}
.order-notifications__primary[aria-busy="true"] {
  opacity: 1;
}
.order-notifications__dismiss {
  color: var(--customer-text);
  background: var(--customer-surface-muted);
}
</style>
