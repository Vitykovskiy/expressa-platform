<template>
  <tbody
    class="record"
    :class="{ disabled }"
    :aria-label="name"
    @click="!disabled && emit('edit')"
  >
    <tr v-for="(row, index) in rows" :key="row.id">
      <th v-if="index === 0" scope="rowgroup" :rowspan="rows.length">
        <button
          type="button"
          class="open-row"
          :aria-label="label"
          :disabled="disabled"
        >
          {{ name }}
        </button>
      </th>
      <slot :row="row" />
      <td
        v-if="index === 0"
        class="edit"
        :rowspan="rows.length"
        aria-hidden="true"
      >
        <img :src="CATALOG_ASSETS.edit" alt="" />
      </td>
    </tr>
  </tbody>
</template>

<script setup lang="ts" generic="T extends { readonly id: string }">
import { CATALOG_ASSETS } from "./CatalogMenu.constants";

defineProps<{
  name: string;
  label: string;
  disabled: boolean;
  rows: readonly T[];
}>();
defineSlots<{ default(props: { row: T }): unknown }>();
const emit = defineEmits<{ edit: [] }>();
</script>

<style scoped>
/* WebKit не ограничивает абсолютный слой границами tbody. Клик по ячейкам
   всплывает до группы строк, а клавиатурный вход остаётся у кнопки. */
.record {
  border-top: 1px solid var(--catalog-line);
  cursor: pointer;
}
.record.disabled {
  cursor: default;
  opacity: var(--opacity-disabled);
}
.record th {
  text-align: left;
  padding: 0 8px 0 var(--cell);
}
.open-row {
  display: block;
  width: 100%;
  text-align: left;
  overflow-wrap: anywhere;
  min-height: var(--control-size);
  color: var(--color-foreground);
  font-weight: 500;
  cursor: inherit;
  padding-block: 10px;
}
.edit img {
  display: block;
  width: 17px;
  margin-inline: auto var(--cell);
  filter: grayscale(1);
  opacity: 0.65;
}
@media (hover: hover) {
  .record:not(.disabled):hover {
    background: var(--catalog-tint);
  }
  .record:not(.disabled):hover .open-row {
    color: var(--color-primary);
  }
  .record:not(.disabled):hover img {
    filter: none;
    opacity: 1;
  }
}
.open-row:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
  border-radius: 4px;
}
</style>
