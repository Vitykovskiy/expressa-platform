<template>
  <OperationsToggle
    :label="item.name"
    :accessible-label="item.controlLabel"
    :description="description"
    :model-value="checked"
    :disabled="disabled || item.disabledReason !== null"
    :busy="pendingPhase !== null"
    :divider="divider"
    @update:model-value="emit('toggle')"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import OperationsToggle from "../../../shared/ui/operations/OperationsToggle.vue";
import { AVAILABILITY_PENDING_STATUS } from "./AvailabilityToggleRow.constants";
import type { AvailabilityToggleRowProps } from "./AvailabilityToggleRow.types";

const props = defineProps<AvailabilityToggleRowProps>();
const emit = defineEmits<{ toggle: [] }>();

const checked = computed(() =>
  props.item.type === "product"
    ? props.item.persistedAvailable
    : props.item.effectiveAvailable,
);
const description = computed(() => {
  if (props.pendingPhase !== null) {
    return AVAILABILITY_PENDING_STATUS[props.pendingPhase];
  }

  return props.item.description;
});
</script>
