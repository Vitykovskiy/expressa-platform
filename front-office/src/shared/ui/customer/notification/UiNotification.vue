<template>
  <Teleport :to="props.teleportTarget ?? 'body'">
    <div
      v-if="visible && props.message"
      class="ui-notification"
      :class="[
        `ui-notification--${props.variant ?? 'warning'}`,
        { 'ui-notification--persistent': props.persistent },
      ]"
      :role="props.role"
      aria-atomic="true"
    >
      <component
        :is="noticeIcon"
        class="ui-notification__icon"
        :size="20"
        aria-hidden="true"
      />
      <div class="ui-notification__content">
        <p class="ui-notification__message">{{ props.message }}</p>
        <div v-if="$slots.actions" class="ui-notification__actions">
          <slot name="actions" />
        </div>
      </div>
      <UiIconBtn
        class="ui-notification__close"
        aria-label="Закрыть уведомление"
        @click="close"
      >
        <X :size="18" aria-hidden="true" />
      </UiIconBtn>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { CircleAlert, CircleCheck, TriangleAlert, X } from "lucide-vue-next";
import UiIconBtn from "../icon-btn/UiIconBtn.vue";
import {
  UI_NOTIFICATION_DEFAULTS,
  UI_NOTIFICATION_DURATION_MS,
} from "./UiNotification.constants";
import type {
  UiNotificationEmits,
  UiNotificationProps,
} from "./UiNotification.types";

const props = withDefaults(
  defineProps<UiNotificationProps>(),
  UI_NOTIFICATION_DEFAULTS,
);
const emit = defineEmits<UiNotificationEmits>();
const visible = shallowRef(false);
const noticeIcons = {
  warning: TriangleAlert,
  error: CircleAlert,
  success: CircleCheck,
};
const noticeIcon = computed(() => noticeIcons[props.variant ?? "warning"]);

function close(): void {
  if (!visible.value) {
    return;
  }

  visible.value = false;
  emit("close");
}

watch(
  () => [props.message, props.persistent] as const,
  ([message, persistent], _previous, onCleanup) => {
    visible.value = message !== null;
    if (message === null || persistent) {
      return;
    }

    const timeout = window.setTimeout(close, UI_NOTIFICATION_DURATION_MS);

    onCleanup(() => window.clearTimeout(timeout));
  },
  { immediate: true },
);
</script>

<style scoped>
:global(.customer-notification-dialog-content) {
  /* Сохраняет привязку уведомления к экрану внутри доступного диалога. */
  contain: none;
}
.ui-notification {
  position: fixed;
  z-index: var(--customer-layer-notification);
  right: max(var(--customer-space-9), env(safe-area-inset-right));
  bottom: calc(
    var(--customer-size-control-xl) + var(--customer-space-18) +
      env(safe-area-inset-bottom)
  );
  display: flex;
  align-items: flex-start;
  gap: var(--customer-space-5);
  /* Для ширины уведомления принятого макета нет отдельного токена компоновки. */
  width: min(26.25rem, calc(100% - var(--customer-space-16)));
  padding: var(--customer-space-7);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-lg);
  box-shadow: var(--customer-shadow-floating);
  pointer-events: none;
}
.ui-notification--warning {
  --notice-accent: var(--customer-color-warning);
}

.ui-notification--error {
  --notice-accent: var(--customer-error);
}

.ui-notification--success {
  --notice-accent: var(--customer-success);
}

.ui-notification__icon {
  flex-shrink: 0;
  color: var(--notice-accent);
}

.ui-notification__content {
  flex: 1;
  min-width: 0;
}

.ui-notification__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--customer-space-5);
  margin-top: var(--customer-space-3);
  pointer-events: auto;
}

.ui-notification__message {
  margin: 0;
  font-size: var(--customer-font-size-body);
  line-height: var(--customer-line-height-body);
  overflow-wrap: anywhere;
}
.ui-notification__close {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  margin-block-start: calc(-1 * var(--customer-space-7));
  margin-inline-end: calc(-1 * var(--customer-space-5));
  color: var(--customer-text-on-surface);
  background: transparent;
  border: 0;
  border-radius: var(--customer-radius-sm);
  pointer-events: auto;
}
.ui-notification__close:hover:not(:disabled) {
  background: var(--customer-surface-info);
}
@media (min-width: 1024px) {
  .ui-notification {
    top: var(--customer-space-13);
    right: var(--customer-space-13);
    bottom: auto;
    width: 22.5rem; /* Ширина уведомления 360px для настольного экрана; отдельного токена нет. */
  }
}
@media (max-width: 1023px) {
  :global(
    body:has(.cart-screen__checkout-footer, .ui-notification--persistent)
      .ui-notification:not(.ui-notification--persistent)
  ) {
    bottom: calc(11rem + env(safe-area-inset-bottom));
  }
}
.ui-notification--persistent {
  top: auto;
  bottom: max(var(--customer-space-9), env(safe-area-inset-bottom));
}
</style>
