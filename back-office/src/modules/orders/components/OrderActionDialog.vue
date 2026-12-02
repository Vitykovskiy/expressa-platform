<template>
  <OperationsModal
    v-if="copy"
    :open="props.mode !== null"
    :title="props.actionUnavailable ? 'Заказ изменился' : copy.title"
    :description="
      props.actionUnavailable ? 'Действие больше недоступно.' : copy.description
    "
    :width="448"
    layout="confirmation"
    bottom-sheet
    :persistent="props.pending"
    @close="close"
  >
    <template
      v-if="
        props.mode === 'reject' && (!props.actionUnavailable || props.reason)
      "
      #default
    >
      <p v-if="props.actionUnavailable" class="order-action-dialog__reason">
        <strong>Введённая причина</strong>
        {{ props.reason }}
      </p>
      <OperationsInput
        v-else
        label="Причина отмены"
        hide-label
        type="reason"
        :model-value="props.reason"
        placeholder="Причина отмены"
        :disabled="props.pending"
        @update:model-value="emit('update:reason', $event)"
      />
    </template>
    <template #actions>
      <OperationsButton
        :label="dismissLabel"
        :kind="props.actionUnavailable ? 'primary' : 'ghost'"
        compact
        :disabled="props.pending"
        @click="close"
      />
      <OperationsButton
        v-if="!props.actionUnavailable"
        :label="props.pending ? 'Выполняем…' : copy.action"
        :kind="props.mode === 'reject' ? 'destructive' : 'primary'"
        compact
        :disabled="!canSubmit"
        @click="submit"
      />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { getOperationsFormState } from "../../../shared/ui/operations/operations-form-state";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import { ORDER_DIALOG_COPY } from "./OrderActionDialog.constants";
import type {
  OrderActionDialogProps,
  OrderActionDialogEmits,
} from "./OrderActionDialog.types";

const props = defineProps<OrderActionDialogProps>();
const emit = defineEmits<OrderActionDialogEmits>();

const copy = computed(() =>
  props.mode === null ? null : ORDER_DIALOG_COPY[props.mode],
);

const dismissLabel = computed(() => {
  if (props.actionUnavailable) {
    return "К заказам";
  }

  return props.mode === "reject" ? "Оставить заказ" : "Отмена";
});

const formState = computed(() =>
  getOperationsFormState(
    props.mode === "issue" || props.reason.length > 0,
    props.pending,
  ),
);

// Хранилище проверяет, доступно ли действие для снимка заказа, и в диалоге выдачи, и при отмене заказа.
const canSubmit = computed(
  () =>
    props.mode !== null &&
    !props.actionUnavailable &&
    !props.commandsDisabled &&
    formState.value === "dirty" &&
    (props.mode === "issue" || props.reason.trim().length > 0),
);

function close() {
  if (!props.pending) {
    emit("close");
  }
}

function submit() {
  if (canSubmit.value) {
    emit("submit");
  }
}
</script>

<style scoped>
.order-action-dialog__reason {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.order-action-dialog__reason strong {
  display: block;
}
</style>
