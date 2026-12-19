<template>
  <div
    v-if="props.group.displayMode === 'picker' && props.group.options.length"
    ref="container"
    class="option-group"
  >
    <ui-btn
      class="option-trigger"
      :class="{ 'option-trigger--selected': chosen.length }"
      :aria-controls="panelId"
      :aria-expanded="open"
      :disabled="props.disabled || !available.length"
      type="button"
      @click="toggle"
    >
      <span>{{ triggerLabel }}</span>
      <span v-if="priceLabel" class="option-trigger__price">{{
        priceLabel
      }}</span>
      <ChevronDown aria-hidden="true" :size="16" />
    </ui-btn>
    <div v-show="open" :id="panelId" class="option-panel">
      <slot :show-prices="!uniformPrice" />
    </div>
  </div>
  <slot v-else :show-prices="true" />
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from "vue";
import { ChevronDown } from "lucide-vue-next";
import { formatRubles } from "@/entities/customer/model/money";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import type { ProductOptionPickerProps } from "./ProductOptionPicker.types";

const props = defineProps<ProductOptionPickerProps>();

defineSlots<{ default(props: { showPrices: boolean }): unknown }>();

const container = useTemplateRef<HTMLDivElement>("container");

const panelId = useId();
const open = ref(false);
const available = computed(() =>
  props.group.options.filter((option) => option.isAvailable),
);
const chosen = computed(() =>
  props.group.options.filter((option) => props.selected.includes(option.id)),
);
const uniformPrice = computed(() =>
  props.group.options.every(
    (option) => option.priceDelta === props.group.options[0]?.priceDelta,
  ),
);
const triggerLabel = computed(() => {
  if (open.value) {
    return props.group.name;
  }

  const names = chosen.value.map((option) => option.name);

  if (names.length > 2) {
    return props.group.name + " · " + names.length;
  }

  return [props.group.name, ...names].join(" · ");
});
const priceLabel = computed(() => {
  if (!open.value && chosen.value.length) {
    const sum = chosen.value.reduce(
      (total, option) => total + option.priceDelta,
      0,
    );

    return sum ? "+" + formatRubles(sum) : "";
  }

  const prices = available.value.map((option) => option.priceDelta);

  if (!prices.length || prices.every((price) => price === 0)) {
    return "";
  }

  const lowest = Math.min(...prices);

  if (prices.some((price) => price !== lowest)) {
    return "от " + formatRubles(lowest);
  }

  return (
    (props.group.selectionType === "multiple" ? "по " : "+") +
    formatRubles(lowest)
  );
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
.option-trigger__price {
  white-space: nowrap;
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
