<template>
  <ui-dialog
    :model-value="props.modelValue"
    label="Подтверждение замены корзины"
    max-width="28rem"
    :return-focus-to="props.returnFocusTo"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <section class="order-repeat-dialog" aria-labelledby="repeat-title">
      <header class="order-repeat-dialog-header">
        <h2 id="repeat-title">Заменить корзину?</h2>
        <ui-icon-btn
          type="button"
          class="order-repeat-dialog-close"
          aria-label="Закрыть подтверждение замены корзины"
          @click="emit('update:modelValue', false)"
        >
          <X :size="20" aria-hidden="true" />
        </ui-icon-btn>
      </header>
      <p>Товары в корзине будут заменены.</p>
      <footer class="order-repeat-dialog-actions">
        <ui-btn
          type="button"
          class="order-repeat-dialog-cancel"
          autofocus
          @click="emit('update:modelValue', false)"
        >
          Отмена
        </ui-btn>
        <ui-btn
          type="button"
          class="order-repeat-dialog-confirm"
          @click="emit('confirm')"
        >
          Заменить
        </ui-btn>
      </footer>
    </section>
  </ui-dialog>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";

import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import UiDialog from "@/shared/ui/customer/dialog/UiDialog.vue";

import type {
  OrderRepeatDialogEmits,
  OrderRepeatDialogProps,
} from "./OrderRepeatDialog.types";

const props = defineProps<OrderRepeatDialogProps>();
const emit = defineEmits<OrderRepeatDialogEmits>();
</script>

<style scoped>
.order-repeat-dialog {
  display: flex;
  flex-direction: column;
  gap: var(--customer-space-9);
  max-height: calc(100dvh - var(--customer-space-18));
  padding: var(--customer-space-11);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-lg);
}

.order-repeat-dialog-header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
}

.order-repeat-dialog-header h2 {
  margin: 0;
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
}

.order-repeat-dialog-close {
  flex: 0 0 auto;
  color: var(--customer-color-blue-500);
  background: var(--customer-color-blue-500-10);
  border: 0;
}

.order-repeat-dialog-close:hover:not(:disabled) {
  background: var(--customer-color-blue-500-10);
}

.order-repeat-dialog p {
  margin: 0;
  min-height: 0;
  overflow-y: auto;
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
  line-height: var(--customer-line-height-relaxed);
}

.order-repeat-dialog-actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: var(--customer-space-5);
}

.order-repeat-dialog-actions .ui-btn {
  flex: 1 1 8rem;
  min-height: 44px;
  padding: var(--customer-space-5) var(--customer-space-7);
  border-radius: var(--customer-radius-sm);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
  line-height: var(--customer-line-height-label);
}

.order-repeat-dialog-cancel {
  color: var(--customer-color-blue-500);
  background: var(--customer-color-blue-500-10);
}

.order-repeat-dialog-confirm {
  color: var(--customer-color-text-on-brand);
  background: var(--customer-color-action-primary);
}
</style>
