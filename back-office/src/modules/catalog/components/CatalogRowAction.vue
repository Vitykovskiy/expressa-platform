<template>
  <button
    type="button"
    class="open-row"
    :aria-label="label"
    :disabled="disabled"
    @click="emit('edit')"
  >
    {{ name }}
    <img :src="CATALOG_ASSETS.edit" alt="" />
  </button>
</template>
<script setup lang="ts">
import { CATALOG_ASSETS } from "./CatalogMenu.constants";

defineProps<{ name: string; label: string; disabled: boolean }>();
const emit = defineEmits<{ edit: [] }>();
</script>

<style scoped>
/* Одна кнопка покрывает всю запись, в том числе строки нескольких размеров. */
.open-row {
  display: block;
  text-align: left;
  overflow-wrap: anywhere;
  min-height: var(--control-size);
  color: var(--color-foreground);
  font-weight: 500;
  cursor: pointer;
  padding-block: 10px;
}
.open-row::after {
  content: "";
  position: absolute;
  inset: 0;
}
.open-row img {
  width: 17px;
  position: absolute;
  top: 50%;
  right: var(--cell);
  transform: translateY(-50%);
  filter: grayscale(1);
  opacity: 0.65;
}
.open-row:enabled:is(:hover, :focus-visible) {
  color: var(--color-primary);
}
.open-row:enabled:is(:hover, :focus-visible) img {
  filter: none;
  opacity: 1;
}
.open-row:focus-visible {
  outline: none;
}
.open-row:focus-visible::after {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.open-row:disabled {
  cursor: default;
  opacity: var(--opacity-disabled);
}
</style>
