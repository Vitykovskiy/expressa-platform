<template>
  <UiDialog
    :model-value="props.open"
    :close-on-back="false"
    class="auth-dialog-overlay"
    :class="{ 'auth-dialog-overlay--compact': props.compact }"
    label="Вход в аккаунт"
    content-class="customer-notification-dialog-content"
    max-width="440"
    @update:model-value="updateOpen"
    @after-leave="emit('afterLeave')"
  >
    <div class="auth-dialog" :class="{ 'auth-dialog--compact': props.compact }">
      <UiIconBtn
        class="auth-dialog__close"
        type="button"
        aria-label="Закрыть окно входа"
        @click="emit('close')"
      >
        <X :size="20" aria-hidden="true" />
      </UiIconBtn>
      <slot />
    </div>
    <slot name="notification" />
  </UiDialog>
</template>

<script setup lang="ts">
import { provide } from "vue";
import { X } from "lucide-vue-next";
import UiDialog from "@/shared/ui/customer/dialog/UiDialog.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { profileAuthDialogKey } from "./AuthDialog.constants";

const props = defineProps<{ open: boolean; compact?: boolean }>();
const emit = defineEmits<{ close: []; afterLeave: [] }>();

provide(profileAuthDialogKey, true);

function updateOpen(open: boolean): void {
  if (!open) {
    emit("close");
  }
}
</script>

<style scoped>
.auth-dialog {
  position: relative;
  display: flex;
  flex-direction: column;
  max-height: calc(
    var(--customer-viewport-height, 100dvh) - var(--customer-space-18)
  );
  overflow: clip;
  background: var(--customer-background);
  border-radius: var(--customer-radius-xl);
}

.auth-dialog__close {
  position: absolute;
  z-index: 2;
  top: var(--customer-space-6);
  right: var(--customer-space-6);
}

.auth-dialog :deep(.auth-screen) {
  padding-top: var(--customer-space-17);
  padding-bottom: var(--customer-space-13);
}

.auth-dialog :deep(.auth-content) {
  gap: var(--customer-space-8);
}

.auth-dialog :deep(.state-icon) {
  width: 3rem;
  height: 3rem;
}

:global(.auth-dialog-overlay) {
  top: var(--customer-viewport-top, 0px);
  bottom: auto;
  height: var(--customer-viewport-height, 100dvh);
}

:global(.auth-dialog-overlay--compact) {
  --auth-notification-room: 0px;
}

:global(.auth-dialog-overlay--compact:has(.ui-notification)) {
  --auth-notification-room: calc(
    var(--customer-notice-height, 68px) + var(--customer-space-7) +
      env(safe-area-inset-top)
  );
  padding-top: var(--auth-notification-room);
}

:global(.auth-dialog-overlay--compact > .v-overlay__content) {
  max-height: calc(100% - var(--auth-notification-room) - 1rem);
  margin-block: var(--customer-space-5);
}

.auth-dialog--compact {
  max-height: calc(
    var(--customer-viewport-height, 100dvh) - var(--auth-notification-room) -
      var(--customer-space-9)
  );
}

.auth-dialog--compact :deep(.auth-screen) {
  align-items: flex-start;
  padding: var(--customer-space-9);
}

.auth-dialog--compact :deep(.auth-content) {
  gap: var(--customer-space-6);
}

.auth-dialog--compact :deep(.state-icon) {
  display: none;
}

.auth-dialog--compact :deep(.auth-heading) {
  position: static;
  width: 100%;
  margin: 0;
  text-align: start;
}

.auth-dialog--compact :deep(.auth-title) {
  min-height: 44px;
  padding-inline-end: calc(44px + var(--customer-space-5));
  font-size: var(--customer-font-size-4xl);
  line-height: var(--customer-line-height-page-heading);
}

.auth-dialog--compact :deep(.auth-description) {
  font-size: var(--customer-font-size-sm);
}

.auth-dialog--compact :deep(.auth-form__primary-button) {
  min-height: 3rem;
}

.auth-dialog--compact .auth-dialog__close {
  top: var(--customer-space-9);
  right: var(--customer-space-9);
}
</style>
