<template>
  <div class="group-list">
    <CatalogChoice
      v-for="option in props.options"
      :key="option.value"
      class="option"
      :model-value="props.modelValue.includes(option.value)"
      :label="option.label"
      :hint="option.hint ?? ''"
      :disabled="props.disabled || !!option.disabled"
      @update:model-value="setSelected(option.value, $event)"
    />
  </div>
</template>

<script setup lang="ts">
import CatalogChoice from "./CatalogChoice.vue";
import type {
  CatalogOptionGroupSelectEmits,
  CatalogOptionGroupSelectProps,
} from "./CatalogOptionGroupSelect.types";

const props = defineProps<CatalogOptionGroupSelectProps>();
const emit = defineEmits<CatalogOptionGroupSelectEmits>();

function setSelected(id: string, selected: boolean) {
  const ids = selected
    ? [...props.modelValue, id]
    : props.modelValue.filter((value) => value !== id);

  emit("update:modelValue", ids);
}
</script>

<style scoped>
.group-list {
  display: grid;
  gap: 8px;
  grid-template-columns: minmax(0, 1fr);
}
.option {
  padding: 11px 14px;
  border-radius: 12px;
  border: 1px solid var(--color-border);
}
.option:has(:checked) {
  border-color: color-mix(
    in srgb,
    var(--color-primary) 32%,
    var(--color-surface)
  );
  background: var(--catalog-tint);
}
@media (hover: hover) {
  .option:has(:enabled):hover {
    border-color: var(--color-primary);
  }
}
</style>
