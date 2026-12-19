<template>
  <div
    v-if="props.group.displayMode === 'picker' && props.group.options.length"
    ref="container"
    class="option-group"
  >
    <ui-btn
      class="option-trigger"
      :class="{ 'option-trigger--selected': props.selected.length }"
      :aria-controls="panelId"
      :aria-expanded="open"
      :disabled="props.disabled || !hasAvailableOptions"
      type="button"
      @click="toggle"
    >
      <span>{{ triggerLabel }}</span>
      <ChevronDown aria-hidden="true" :size="16" />
    </ui-btn>
    <div v-show="open" :id="panelId" class="option-panel">
      <slot />
    </div>
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from "vue";
import { ChevronDown } from "lucide-vue-next";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import type { ProductOptionPickerProps } from "./ProductOptionPicker.types";

const props = defineProps<ProductOptionPickerProps>();

defineSlots<{ default(): unknown }>();

const container = useTemplateRef<HTMLDivElement>("container");

const panelId = useId();
const open = ref(false);
const hasAvailableOptions = computed(() =>
  props.group.options.some((option) => option.isAvailable),
);
const triggerLabel = computed(() => {
  if (open.value) {
    return props.group.name;
  }

  const names = props.group.options
    .filter((option) => props.selected.includes(option.id))
    .map((option) => option.name);

  if (names.length > 2) {
    return props.group.name + " · выбрано " + names.length;
  }

  return [props.group.name, ...names].join(" · ");
});

async function toggle(): Promise<void> {
  open.value = !open.value;
  if (open.value) {
    await nextTick();
    container.value?.scrollIntoView({ block: "nearest" });
  }
}
</script>

<style scoped>
.option-group {
  scroll-margin-block: var(--customer-space-7);
}
.option-trigger {
  max-width: 100%;
  gap: var(--customer-space-5);
  padding: var(--customer-space-5) var(--customer-space-8);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
  text-align: left;
}
.option-trigger svg {
  flex: none;
}
.option-trigger[aria-expanded="true"] svg {
  transform: rotate(180deg);
}
.option-trigger:focus-visible {
  outline: 2px solid var(--customer-color-focus);
  outline-offset: 2px;
}
.option-trigger--selected {
  color: var(--customer-background);
  background: var(--customer-surface);
}
.option-panel {
  padding-top: var(--customer-space-7);
}
</style>
