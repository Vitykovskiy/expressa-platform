<template>
  <OperationsToggle
    :label="item.name"
    :accessible-label="item.controlLabel"
    :description="item.description"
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
import type { AvailabilityToggleRowProps } from "./AvailabilityToggleRow.types";

const props = defineProps<AvailabilityToggleRowProps>();
const emit = defineEmits<{ toggle: [] }>();

const checked = computed(() =>
  props.item.type === "product"
    ? props.item.persistedAvailable
    : props.item.effectiveAvailable,
);
</script>
