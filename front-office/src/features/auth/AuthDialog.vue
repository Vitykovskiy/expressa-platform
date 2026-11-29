<template>
  <UiDialog
    :model-value="props.open"
    :close-on-back="false"
    label="Вход в аккаунт"
    content-class="customer-notification-dialog-content"
    max-width="440"
    @update:model-value="updateOpen"
    @after-leave="emit('afterLeave')"
  >
    <div class="auth-dialog">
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

const props = defineProps<{ open: boolean }>();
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
  max-height: calc(100dvh - var(--customer-space-18));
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

@media (max-height: 32rem) {
  .auth-dialog :deep(.auth-screen) {
    padding-block: var(--customer-space-5) var(--customer-space-3);
  }

  .auth-dialog :deep(.auth-heading) {
    margin-inline: var(--customer-size-control-lg);
  }
}
</style>
