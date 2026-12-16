<template>
  <ui-dialog
    :model-value="props.modelValue"
    label="Подтверждение отмены заказа"
    max-width="28rem"
    :return-focus-to="props.returnFocusTo"
    @after-enter="focusSafeChoice"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <section class="order-cancel-dialog" :aria-busy="props.pending">
      <h2>Отменить заказ №{{ props.orderNumber }}?</h2>
      <p>После отмены заказ не будут готовить.</p>
      <footer ref="actions" class="order-cancel-dialog__actions">
        <ui-btn
          type="button"
          class="order-cancel-dialog__keep"
          :disabled="props.pending"
          @click="emit('update:modelValue', false)"
        >
          Оставить заказ
        </ui-btn>
        <ui-btn
          type="button"
          class="order-cancel-dialog__confirm"
          :loading="props.pending"
          @click="emit('confirm')"
        >
          Отменить заказ
        </ui-btn>
      </footer>
    </section>
  </ui-dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";

import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiDialog from "@/shared/ui/customer/dialog/UiDialog.vue";
import type {
  OrderCancelDialogEmits,
  OrderCancelDialogProps,
} from "./OrderCancelDialog.types";

const props = defineProps<OrderCancelDialogProps>();
const emit = defineEmits<OrderCancelDialogEmits>();
const actions = ref<HTMLElement | null>(null);

function focusSafeChoice(): void {
  actions.value?.querySelector<HTMLButtonElement>("button")?.focus();
}
</script>

<style scoped>
.order-cancel-dialog {
  display: grid;
  gap: var(--customer-space-7);
  padding: var(--customer-space-11);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-lg);
}

.order-cancel-dialog h2,
.order-cancel-dialog p {
  margin: 0;
}

.order-cancel-dialog h2 {
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-extrabold);
}

.order-cancel-dialog p {
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
}

.order-cancel-dialog__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--customer-space-5);
}

.order-cancel-dialog__actions .ui-btn {
  flex: 1 1 8rem;
  padding: var(--customer-space-5) var(--customer-space-7);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}

.order-cancel-dialog__keep {
  color: var(--customer-color-blue-500);
  background: var(--customer-color-blue-500-10);
}

.order-cancel-dialog__confirm {
  color: var(--customer-danger);
  background: var(--customer-color-danger-surface);
}
</style>
