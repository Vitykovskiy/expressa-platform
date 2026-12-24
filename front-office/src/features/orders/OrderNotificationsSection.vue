<template>
  <aside
    v-if="visible"
    class="order-notifications"
    aria-labelledby="order-notifications-title"
  >
    <Bell class="order-notifications__icon" :size="21" aria-hidden="true" />
    <div class="order-notifications__content">
      <h2 id="order-notifications-title">
        {{ orderNotificationsInvitationMessage }}
      </h2>
      <p>Сообщим о статусе заказа.</p>
      <div ref="section" class="order-notifications__actions">
        <ui-btn
          class="order-notifications__primary"
          type="button"
          aria-label="Включить уведомления"
          :loading="notifications.operation !== null"
          @click="enable"
        >
          Включить
        </ui-btn>
        <ui-btn
          class="order-notifications__secondary"
          type="button"
          :disabled="notifications.operation !== null"
          @click="dismiss"
        >
          Не сейчас
        </ui-btn>
      </div>
    </div>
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
import { Bell } from "lucide-vue-next";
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
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--customer-space-6);
  padding: var(--customer-space-8);
  border-radius: var(--customer-radius-lg);
  background: var(--customer-surface);
  color: var(--customer-text-on-surface);
}
.order-notifications__icon {
  color: var(--customer-background);
}
.order-notifications h2 {
  margin: 0;
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
}
.order-notifications p {
  margin: var(--customer-space-3) 0 var(--customer-space-6);
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-body);
}
.order-notifications__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--customer-space-5);
}
.order-notifications__actions .ui-btn {
  min-height: 44px;
  padding-inline: var(--customer-space-7);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}
.order-notifications__primary {
  color: var(--customer-text);
  background: var(--customer-background);
}
.order-notifications__primary[aria-busy="true"] {
  opacity: 1;
}
.order-notifications__secondary {
  color: var(--customer-text-on-surface);
  background: var(--customer-surface-info);
}
@media (min-width: 768px) {
  .order-notifications {
    align-items: center;
  }
  .order-notifications__content {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--customer-space-3) var(--customer-space-9);
  }
  .order-notifications p {
    margin: 0;
  }
  .order-notifications__actions {
    grid-area: 1 / 2 / 3 / 3;
    align-self: center;
  }
}
</style>
