<template>
  <UiDialog
    :model-value="props.open"
    :close-on-back="false"
    class="customer-notification-dialog"
    :class="{ 'customer-notification-dialog--compact': props.compact }"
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
  min-height: 0;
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

.auth-dialog--compact :deep(.auth-screen) {
  align-items: flex-start;
  padding: 0 var(--customer-space-9) var(--customer-space-5);
  scroll-padding-top: var(--customer-size-control-xl);
}

.auth-dialog--compact :deep(.auth-content) {
  gap: var(--customer-space-3);
}

.auth-dialog--compact :deep(.state-icon) {
  display: none;
}

.auth-dialog--compact :deep(.auth-heading) {
  display: contents;
}

.auth-dialog--compact :deep(.auth-title) {
  position: sticky;
  top: 0;
  z-index: 1;
  width: 100%;
  min-height: var(--customer-size-control-xl);
  padding-block: var(--customer-space-3);
  padding-inline-end: calc(44px + var(--customer-space-5));
  display: flex;
  align-items: center;
  background: var(--customer-background);
  text-align: start;
  font-size: var(--customer-font-size-4xl);
  line-height: var(--customer-line-height-page-heading);
}

.auth-dialog--compact :deep(.auth-description) {
  align-self: flex-start;
  margin: 0;
  font-size: var(--customer-font-size-sm);
}

.auth-dialog--compact :deep(.auth-form__primary-button[size="x-large"]) {
  min-height: 44px;
}

.auth-dialog--compact :deep(.auth-form--otp input) {
  padding-block: var(--customer-space-3);
}

.auth-dialog--compact .auth-dialog__close {
  top: var(--customer-space-3);
  right: var(--customer-space-9);
}
</style>
