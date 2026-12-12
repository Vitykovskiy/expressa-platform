<template>
  <OperationsModal
    open
    bottom-sheet
    layout="confirmation"
    :title="title"
    :description="identity"
    :persistent="pending"
    @close="emit('close')"
  >
    <form
      :id="formId"
      class="customer-block-dialog__form"
      :aria-busy="pending"
      @submit.prevent="submit"
    >
      <p class="customer-block-dialog__effect">{{ effect }}</p>
      <OperationsInput
        v-if="blocking"
        label="Причина блокировки"
        type="textarea"
        :model-value="props.draft.reason"
        :disabled="pending"
        required
        @update:model-value="emit('updateReason', $event)"
      />
    </form>
    <template #actions>
      <OperationsButton
        label="Отмена"
        kind="secondary"
        :disabled="pending"
        @click="emit('close')"
      />
      <OperationsButton
        :label="pending ? 'Сохранение…' : action"
        :kind="blocking ? 'destructive' : 'primary'"
        type="submit"
        :form="formId"
        :disabled="!props.canSubmit"
      />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import type {
  CustomerBlockDialogEmits,
  CustomerBlockDialogProps,
} from "./Users.types";

const props = defineProps<CustomerBlockDialogProps>();
const emit = defineEmits<CustomerBlockDialogEmits>();
const formId = useId();
const pending = computed(() => props.formState === "pending");
const blocking = computed(() => !props.draft.customer.blocked);
const action = computed(() =>
  blocking.value ? "Блокировать" : "Разблокировать",
);
const title = computed(() => `${action.value} клиента?`);
const identity = computed(
  () => `${props.draft.customer.name}, ${props.draft.customer.phone}`,
);
const effect = computed(() =>
  blocking.value
    ? "Клиент потеряет доступ к аккаунту. Его заказы сохранятся."
    : "Клиент сможет снова войти в аккаунт.",
);

function submit() {
  if (props.canSubmit) {
    emit("submit");
  }
}
</script>

<style scoped>
.customer-block-dialog__form {
  display: grid;
  gap: 12px;
}
.customer-block-dialog__effect {
  margin: 0;
  color: var(--color-foreground);
  font-size: 14px;
  line-height: 20px;
}
</style>
