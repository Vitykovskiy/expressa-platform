<template>
  <ui-dialog
    :label="accountSettingsDialogLabel"
    class="account-settings-overlay"
    max-width="28rem"
    content-class="customer-notification-dialog-content"
    :width="'calc(100% - 3rem)'"
    :model-value="props.modelValue"
    :return-focus-to="props.returnFocusTo"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="account-settings-frame">
      <section
        class="account-settings"
        aria-labelledby="account-settings-title"
      >
        <header class="account-settings__header">
          <h2 id="account-settings-title">Аккаунт</h2>
          <ui-icon-btn
            class="account-settings__close"
            aria-label="Закрыть настройки аккаунта"
            type="button"
            @click="emit('update:modelValue', false)"
          >
            <X aria-hidden="true" :size="18" :stroke-width="2.5" />
          </ui-icon-btn>
        </header>
        <div
          v-if="props.authenticated"
          class="account-settings__body"
          role="region"
          aria-label="Телефон и уведомления"
          tabindex="0"
        >
          <div class="account-settings__row account-settings__phone">
            <span class="account-settings__row-icon" aria-hidden="true">
              <Smartphone :size="22" :stroke-width="2" />
            </span>
            <div class="account-settings__row-content">
              <span class="account-settings__row-label">Номер телефона</span>
              <p>{{ formattedPhone }}</p>
            </div>
          </div>
          <section
            class="account-settings__notifications"
            aria-labelledby="account-notifications-title"
          >
            <div
              class="account-settings__row account-settings__notification-head"
            >
              <div class="account-settings__row-content">
                <h3 id="account-notifications-title">Уведомления о заказах</h3>
                <p
                  id="account-notifications-state"
                  ref="notificationStatusElement"
                  class="account-settings__status"
                  aria-live="polite"
                  tabindex="-1"
                >
                  {{ notificationStatus }}
                </p>
              </div>
              <UiToggle
                v-if="showToggle"
                id="account-notifications-toggle"
                label="Уведомления о заказах"
                aria-describedby="account-notifications-state"
                :model-value="isEnabled"
                :disabled="
                  isBusy || (!isEnabled && notifications.enrollment === null)
                "
                :loading="notifications.operation !== null"
                @update:model-value="toggleNotifications"
              />
            </div>
            <p
              v-if="notificationGuidance?.note"
              class="account-settings__status"
            >
              {{ notificationGuidance.note }}
            </p>
            <div
              v-if="notificationGuidance?.steps"
              class="account-settings__instructions"
            >
              <AccountGuidanceSteps :steps="notificationGuidance.steps" />
            </div>
            <ui-btn
              v-if="showPermissionRefresh"
              id="account-notifications-refresh"
              class="account-settings__permission-refresh"
              :disabled="isBusy"
              type="button"
              @click="refreshNotificationPermission"
            >
              Проверить разрешение
            </ui-btn>
          </section>
          <details v-if="androidInstallation" class="account-settings__install">
            <summary>Установить «Экспрессу»</summary>
            <div class="account-settings__install-steps">
              <AccountGuidanceSteps :steps="androidInstallation.steps" />
              <p>{{ androidInstallation.note }}</p>
            </div>
          </details>
        </div>
        <footer v-if="props.authenticated" class="account-settings__footer">
          <ui-btn
            class="account-settings__logout"
            :disabled="notifications.operation !== null"
            type="button"
            :loading="props.logoutPending"
            @click="emit('signOut')"
          >
            <span class="account-settings__row-icon" aria-hidden="true">
              <LogOut :size="22" :stroke-width="2.5" />
            </span>
            <span>Выйти из аккаунта</span>
          </ui-btn>
          <AccountVersions
            v-if="showVersions"
            :active="props.modelValue"
            :account-id="props.accountId"
          />
        </footer>
      </section>
      <slot name="notification" />
    </div>
  </ui-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { LogOut, Smartphone, X } from "lucide-vue-next";
import { useOrderNotificationsStore } from "@/entities/customer/model/order-notifications.store";
import { orderNotificationsMessages } from "@/entities/customer/model/order-notifications.store.constants";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiDialog from "@/shared/ui/customer/dialog/UiDialog.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import UiToggle from "@/shared/ui/customer/toggle/UiToggle.vue";
import { rememberNotificationInvitationChoice } from "@/entities/customer/model/notification-invitation";
import { readBrowserEnvironment } from "@/shared/lib/browser-environment";
import {
  getAndroidInstallation,
  getNotificationGuidance,
  observeAccountNotificationAvailability,
} from "./account-install-guidance";
import AccountGuidanceSteps from "./AccountGuidanceSteps.vue";
import { accountSettingsDialogLabel } from "./AccountSettingsDialog.constants";
import AccountVersions from "./AccountVersions.vue";
import type {
  AccountSettingsDialogEmits,
  AccountSettingsDialogProps,
} from "./AccountSettingsDialog.types";

const props = defineProps<AccountSettingsDialogProps>();
const emit = defineEmits<AccountSettingsDialogEmits>();
const notifications = useOrderNotificationsStore();
const showVersions = import.meta.env.VITE_APP_ENV !== "production";
const isBusy = computed(
  () => notifications.operation !== null || props.logoutPending,
);
const isEnabled = computed(
  () =>
    notifications.association === "current" &&
    notifications.state !== "failed_check" &&
    notifications.state !== "worker_unavailable" &&
    "Notification" in window &&
    Notification.permission === "granted",
);
const notificationStatusElement = useTemplateRef<HTMLParagraphElement>(
  "notificationStatusElement",
);
const environment = readBrowserEnvironment();
const androidInstallation = getAndroidInstallation(environment);
const notificationGuidance = computed(() => {
  const state = notifications.state;
  const availability =
    state === "denied" || state === "unsupported" ? state : null;

  return getNotificationGuidance(environment, availability);
});
const showToggle = computed(
  () =>
    notificationGuidance.value === null &&
    (isEnabled.value ||
      notifications.enrollment !== null ||
      notifications.operation === "inspect"),
);
const showPermissionRefresh = computed(
  () =>
    notifications.state === "denied" ||
    notifications.state === "failed_check" ||
    notifications.state === "worker_unavailable",
);
const notificationStatus = computed(() => {
  if (notificationGuidance.value) {
    return notificationGuidance.value.status;
  }

  if (notifications.operation === "inspect") {
    return "Проверяем доступность…";
  }

  if (!showToggle.value) {
    return "Не удалось проверить уведомления.";
  }

  return isEnabled.value ? "Включены" : "Выключены";
});
const formattedPhone = computed(() =>
  props.accountLabel.replace(
    /^(\+7)(\d{3})(\d{3})(\d{2})(\d{2})$/,
    "$1 ($2) $3-$4-$5",
  ),
);

watch(
  [() => props.modelValue, () => props.authenticated, () => props.accountId],
  ([open, authenticated, accountId], _previous, onCleanup) => {
    if (!open || !authenticated || accountId === null) {
      return;
    }

    onCleanup(
      observeAccountNotificationAvailability(refreshNotificationPermission),
    );
    refreshNotificationPermission();
  },
  { immediate: true },
);

watch([showToggle, showPermissionRefresh], async ([toggle, refresh]) => {
  const activeId = document.activeElement?.id;

  if (
    (!toggle && activeId === "account-notifications-toggle") ||
    (!refresh && activeId === "account-notifications-refresh")
  ) {
    await nextTick();

    if (props.modelValue) {
      notificationStatusElement.value?.focus();
    }
  }
});

watch(
  () => props.logoutError,
  (message) => {
    if (message !== null) {
      emit("feedback", message);
    }
  },
);

function refreshNotificationPermission(): void {
  void notifications.inspect();
}

async function toggleNotifications(): Promise<void> {
  if (isBusy.value) {
    return;
  }

  const accountId = props.accountId;
  const wasEnabled = isEnabled.value;

  if (accountId !== null) {
    rememberNotificationInvitationChoice(accountId);
  }

  if (wasEnabled) {
    await notifications.disable();
  } else {
    await notifications.enable();
  }

  if (props.accountId !== accountId || !props.modelValue) {
    return;
  }

  if (notifications.state === "failed_enable") {
    emit("feedback", orderNotificationsMessages.failedEnable);
  } else if (notifications.state === "failed_disable") {
    emit("feedback", orderNotificationsMessages.failedDisable);
  }
}
</script>

<style scoped>
:global(.account-settings-overlay) {
  --v-overlay-opacity: 0.12;
}

.account-settings-frame {
  --account-viewport-height: calc(
    100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom)
  );
}

.account-settings {
  display: flex;
  flex-direction: column;
  gap: var(--customer-space-9);
  max-height: calc(var(--account-viewport-height) - var(--customer-space-18));
  padding: var(--customer-space-11);
  color: var(--customer-text-account);
  background: var(--customer-surface-account);
  border-radius: var(--customer-space-12);
}
.account-settings h2,
.account-settings h3,
.account-settings p {
  margin: 0;
}
.account-settings__header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
}
.account-settings__header h2 {
  font-family: var(--customer-font-family-heading);
  font-size: var(--customer-font-size-4xl);
  font-weight: var(--customer-font-weight-extrabold);
}
.account-settings__body {
  display: grid;
  align-content: start;
  gap: var(--customer-space-9);
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: thin;
}
.account-settings__install {
  border: 1px solid var(--customer-border-account);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-body);
  line-height: var(--customer-line-height-label);
}
.account-settings__install summary {
  min-height: 44px;
  padding: var(--customer-space-7);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  cursor: pointer;
}
.account-settings__install-steps {
  display: grid;
  gap: var(--customer-space-3);
  padding: 0 var(--customer-space-7) var(--customer-space-7);
}
.account-settings__close {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  color: var(--customer-text-account);
  background: transparent;
  border: 1px solid var(--customer-border-account);
}
.account-settings__close:hover:not(:disabled) {
  background: var(--customer-surface-account-preference);
}
.account-settings__row {
  display: flex;
  align-items: center;
  gap: var(--customer-space-7);
}
.account-settings__row-icon {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  color: var(--customer-background);
}
.account-settings__row-content {
  display: grid;
  flex: 1;
  gap: var(--customer-space-3);
  min-width: 0;
}
.account-settings__row-label {
  color: var(--customer-text-account);
  font-size: var(--customer-font-size-body);
}
.account-settings__notifications {
  display: grid;
  gap: var(--customer-space-6);
  padding: var(--customer-space-7);
  background: var(--customer-surface-account-preference);
  border-radius: var(--customer-radius-md);
}
.account-settings__notification-head {
  min-height: 44px;
}

.account-settings__instructions {
  padding-top: var(--customer-space-6);
  border-top: 1px solid var(--customer-border-account);
}

.account-settings__notifications h3 {
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
}
.account-settings p {
  overflow-wrap: anywhere;
}
.account-settings__phone p {
  font-size: var(--customer-font-size-2xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
}
.account-settings__status {
  color: var(--customer-text-account);
  font-size: var(--customer-font-size-body);
  line-height: var(--customer-line-height-label);
}
.account-settings__permission-refresh {
  padding: var(--customer-space-3) var(--customer-space-5);
  border: 1px solid var(--customer-border-account);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
}
.account-settings__logout {
  min-height: 48px;
  padding: var(--customer-space-6);
  color: var(--customer-text-account);
  border: 1px solid var(--customer-background);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-extrabold);
  width: 100%;
  gap: var(--customer-space-6);
}
.account-settings__logout:hover:not(:disabled) {
  background: var(--customer-surface-account-preference);
}
.account-settings__footer {
  flex: none;
  padding-top: var(--customer-space-6);
  border-top: 1px solid var(--customer-border-account);
}

@media (max-width: 1023px) {
  .account-settings-frame {
    display: flex;
    flex-direction: column;
    max-height: calc(var(--account-viewport-height) - var(--customer-space-18));
  }

  .account-settings {
    min-height: 0;
  }
}

@media (max-width: 1023px) and (max-height: 32rem) {
  .account-settings,
  .account-settings__body {
    gap: var(--customer-space-6);
  }

  .account-settings {
    padding-block: var(--customer-space-7);
  }

  :global(.account-settings-overlay:has(.ui-notification)) {
    --account-notification-room: calc(
      var(--customer-notice-height, 68px) + var(--customer-space-7) +
        env(safe-area-inset-top)
    );
    padding-block-start: var(--account-notification-room);
  }

  .account-settings-frame:has(.ui-notification) {
    max-height: calc(
      var(--account-viewport-height) - var(--account-notification-room) -
        var(--customer-space-13) * 2
    );
  }

  .account-settings-frame:has(.ui-notification) .account-settings__footer {
    padding-top: var(--customer-space-5);
  }
}
</style>
