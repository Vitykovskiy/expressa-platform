<template>
  <Teleport :to="props.teleportTarget ?? 'body'">
    <div
      ref="notification"
      class="ui-notification ui-notification--error"
      role="alert"
      aria-atomic="true"
    >
      <CircleAlert
        class="ui-notification__icon"
        :size="20"
        aria-hidden="true"
      />
      <p class="ui-notification__message">{{ props.message }}</p>
      <UiIconBtn
        class="ui-notification__close"
        aria-label="Закрыть уведомление"
        @click="emit('close')"
      >
        <X :size="18" aria-hidden="true" />
      </UiIconBtn>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useTemplateRef, watch } from "vue";
import { CircleAlert, X } from "lucide-vue-next";
import UiIconBtn from "../icon-btn/UiIconBtn.vue";
import { UI_NOTIFICATION_DURATION_MS } from "./UiNotification.constants";
import type {
  UiNotificationEmits,
  UiNotificationProps,
} from "./UiNotification.types";

const props = defineProps<UiNotificationProps>();
const emit = defineEmits<UiNotificationEmits>();
const notificationElement = useTemplateRef<HTMLDivElement>("notification");

watch(notificationElement, (element, _previous, onCleanup) => {
  if (element === null) {
    return;
  }

  const reportHeight = () => emit("resize", element.offsetHeight);
  const observer = new ResizeObserver(reportHeight);

  reportHeight();
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});

watch(
  () => props.message,
  (_message, _previous, onCleanup) => {
    const timeout = window.setTimeout(
      () => emit("close"),
      UI_NOTIFICATION_DURATION_MS,
    );

    onCleanup(() => window.clearTimeout(timeout));
  },
  { immediate: true },
);
</script>

<style scoped>
:global(.customer-notification-dialog) {
  --customer-notice-room: env(safe-area-inset-top, 0px);
  top: calc(var(--customer-viewport-top, 0px) + var(--customer-notice-room));
  bottom: auto;
  height: calc(
    var(--customer-viewport-height, 100dvh) - var(--customer-notice-room) -
      env(safe-area-inset-bottom, 0px)
  );
}
:global(.customer-notification-dialog:has(.ui-notification)) {
  --customer-notice-room: calc(
    var(--customer-notice-height, 68px) + var(--customer-notice-inset) +
      env(safe-area-inset-top, 0px)
  );
}
:global(
  .customer-notification-dialog--compact > .customer-notification-dialog-content
) {
  max-height: calc(100% - var(--customer-space-9));
  margin-block: var(--customer-space-5);
}
:global(.customer-notification-dialog-content) {
  /* Сохраняет привязку уведомления к экрану внутри доступного диалога. */
  contain: none;
}
.ui-notification {
  position: fixed;
  z-index: var(--customer-layer-notification);
  top: calc(
    var(--customer-viewport-top, 0px) + env(safe-area-inset-top) +
      var(--customer-notice-inset)
  );
  right: max(var(--customer-space-9), env(safe-area-inset-right));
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
  pointer-events: auto;
}
.ui-notification__icon {
  flex-shrink: 0;
  color: var(--customer-error);
}

.ui-notification__message {
  flex: 1;
  min-width: 0;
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
}
.ui-notification__close:hover:not(:disabled) {
  background: var(--customer-surface-info);
}
@media (min-width: 1024px) {
  .ui-notification {
    right: var(--customer-space-13);
    width: 22.5rem; /* Ширина уведомления 360px для настольного экрана; отдельного токена нет. */
  }
}
</style>
