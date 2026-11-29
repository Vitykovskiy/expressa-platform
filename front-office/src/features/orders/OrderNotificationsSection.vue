<template>
  <UiNotification
    v-if="visible"
    :message="orderNotificationsInvitationMessage"
    variant="warning"
    persistent
    @close="dismiss"
  >
    <template #actions>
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
    </template>
  </UiNotification>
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
import UiNotification from "@/shared/ui/customer/notification/UiNotification.vue";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import { orderNotificationsMessages } from "@/entities/customer/model/order-notifications.store.constants";
import { orderNotificationsInvitationMessage } from "./OrderNotificationsSection.constants";
import type { OrderNotificationsSectionProps } from "./OrderNotificationsSection.types";

const props = defineProps<OrderNotificationsSectionProps>();
const notifications = useOrderNotificationsStore();
const { notify, suppressInvitations } = useCustomerNotifications();
const section = ref<HTMLElement | null>(null);
const dismissed = ref(false);
const exposureRecordedThisVisit = ref(false);
const storageUnavailable = ref(false);
let observer: IntersectionObserver | null = null;
let observationGeneration = 0;
let observationDisposed = false;

const failed = computed(() => notifications.state === "failed_enable");
const visible = computed(
  () =>
    props.eligible &&
    !suppressInvitations.value &&
    props.accountId !== null &&
    !dismissed.value &&
    !storageUnavailable.value &&
    (notifications.state === "off_current" ||
      notifications.state === "other_account" ||
      failed.value) &&
    (!hasNotificationInvitationChoice(props.accountId) ||
      exposureRecordedThisVisit.value),
);

onMounted(() => {
  void notifications.inspect();
  void observeExposure();
});
onBeforeUnmount(() => {
  observationDisposed = true;
  observationGeneration += 1;
  observer?.disconnect();
});
watch(visible, (isVisible) => {
  if (isVisible) {
    void observeExposure();
  } else {
    observationGeneration += 1;
    observer?.disconnect();
  }
});
watch(
  () => props.accountId,
  () => {
    observationGeneration += 1;
    observer?.disconnect();
    dismissed.value = false;
    exposureRecordedThisVisit.value = false;
    storageUnavailable.value = false;
    void observeExposure();
  },
);

async function observeExposure(): Promise<void> {
  const accountId = props.accountId;
  const generation = observationGeneration;

  await nextTick();
  if (
    observationDisposed ||
    generation !== observationGeneration ||
    accountId !== props.accountId
  ) {
    return;
  }

  observer?.disconnect();
  const target = section.value;

  if (target === null || accountId === null) {
    return;
  }

  observer = new IntersectionObserver((entries) => {
    if (
      observationDisposed ||
      generation !== observationGeneration ||
      accountId !== props.accountId ||
      target !== section.value ||
      !visible.value
    ) {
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
  await notifications.enable(notifications.association === "other");

  if (notifications.state === "denied") {
    notify(orderNotificationsMessages.blocked);
  } else if (notifications.state === "failed_enable") {
    notify(orderNotificationsMessages.failedEnable);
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
.order-notifications__actions {
  display: flex;
  gap: var(--customer-space-5);
}
.order-notifications__actions .ui-btn {
  padding-inline: var(--customer-space-5);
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
</style>
