<template>
  <div class="ui-empty-state">
    <div class="ui-empty-state__icon" aria-hidden="true">
      <slot name="icon" />
    </div>
    <p role="status">{{ props.message }}</p>
    <UiBtn empty-state type="button" @click="emit('continueShopping')">
      Перейти в меню
    </UiBtn>
  </div>
</template>

<script setup lang="ts">
import UiBtn from "../btn/UiBtn.vue";

const props = defineProps<{ message: string }>();
const emit = defineEmits<{ continueShopping: [] }>();

defineSlots<{ icon(): unknown }>();
</script>

<style scoped>
.ui-empty-state {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: var(--customer-space-11);
  min-height: 0;
  min-width: 0;
  padding: var(--customer-space-18) var(--customer-space-9);
  overflow-y: auto;
  text-align: center;
}
.ui-empty-state__icon {
  display: grid;
  flex: none;
  width: calc(var(--customer-font-size-7xl) + var(--customer-space-11) * 2);
  height: calc(var(--customer-font-size-7xl) + var(--customer-space-11) * 2);
  place-items: center;
  color: var(--customer-text);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-round);
}
.ui-empty-state__icon :slotted(svg) {
  width: var(--customer-font-size-7xl);
  height: var(--customer-font-size-7xl);
}
.ui-empty-state p {
  margin: 0;
  color: var(--customer-color-white-82);
  font-weight: var(--customer-font-weight-bold);
  overflow-wrap: anywhere;
}
</style>
