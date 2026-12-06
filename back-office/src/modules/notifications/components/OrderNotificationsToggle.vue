<template>
  <div class="notification-settings">
    <section
      ref="notificationPanel"
      aria-label="Уведомления о заказах"
      class="notification-settings__panel"
      tabindex="-1"
    >
      <OperationsToggle
        label="Уведомления о заказах"
        :description="status"
        :accessible-label="
          notifications.enabled
            ? 'Выключить уведомления'
            : 'Включить уведомления'
        "
        :model-value="notifications.enabled"
        :busy="notifications.busy"
        :disabled="
          notifications.busy ||
          (!notifications.enabled && !notifications.canEnable)
        "
        :divider="false"
        @update:model-value="notifications.setEnabled"
      />
      <div
        v-if="notificationGuidance?.steps"
        class="notification-settings__instructions"
      >
        <NotificationGuidanceSteps :steps="notificationGuidance.steps" />
      </div>
      <p v-if="notificationGuidance?.note" class="notification-settings__note">
        {{ notificationGuidance.note }}
      </p>
    </section>
    <section
      v-if="androidInstallation"
      class="notification-settings__installation"
      aria-labelledby="notification-installation-title"
    >
      <h3 id="notification-installation-title">Установить Expressa Admin</h3>
      <NotificationGuidanceSteps :steps="androidInstallation.steps" />
      <p class="notification-settings__note">{{ androidInstallation.note }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onScopeDispose, useTemplateRef, watch } from "vue";
import OperationsToggle from "../../../shared/ui/operations/OperationsToggle.vue";
import {
  getAndroidInstallation,
  getNotificationGuidance,
  observeAccountPermission,
  readAccountBrowser,
} from "../notification-account-guidance";
import { useNotificationsStore } from "../notifications.store";
import NotificationGuidanceSteps from "./NotificationGuidanceSteps.vue";

const notifications = useNotificationsStore();
const notificationPanel = useTemplateRef<HTMLElement>("notificationPanel");
const environment = readAccountBrowser();
const androidInstallation = getAndroidInstallation(environment);
const notificationGuidance = computed(() => {
  const permission = notifications.permission;

  if (permission === null) {
    return getNotificationGuidance(environment, "unsupported");
  }

  return getNotificationGuidance(
    environment,
    permission === "denied" ? "denied" : null,
  );
});
const status = computed(() => {
  if (notificationGuidance.value) {
    return notificationGuidance.value.status;
  }

  if (notifications.busy) {
    return "Проверяем уведомления…";
  }

  if (notifications.refreshFailed) {
    return "Не удалось проверить уведомления. Откройте «Аккаунт» снова.";
  }

  return notifications.enabled ? "Включены" : "Выключены";
});

watch(
  () => notifications.permission,
  async (permission, previous) => {
    const panel = notificationPanel.value;
    const active = globalThis.document.activeElement;

    if (
      panel === null ||
      permission !== "denied" ||
      previous === null ||
      (active !== globalThis.document.body && !panel.contains(active))
    ) {
      return;
    }

    await nextTick();
    panel.focus();
  },
);

onScopeDispose(observeAccountPermission(() => void notifications.refresh()));
</script>

<style scoped>
.notification-settings {
  display: grid;
  gap: 16px;
}

.notification-settings__panel {
  display: grid;
  gap: 8px;
}

.notification-settings__instructions {
  padding-block-start: 10px;
  border-top: 1px solid var(--color-border);
}

.notification-settings__installation {
  display: grid;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
}

.notification-settings__installation h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
}

.notification-settings__note {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 12px;
  line-height: 16px;
}
</style>
