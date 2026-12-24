<template>
  <tbody>
    <tr :id="anchor" class="category" tabindex="-1">
      <th colspan="3">
        <div class="bar">
          <button
            type="button"
            class="name"
            :aria-label="'Редактировать «' + category.name + '»'"
            :disabled="disabled"
            @click="emit('edit')"
          >
            <span>{{ category.name }}</span>
            <img :src="CATALOG_ASSETS.edit" alt="" />
          </button>
          <button
            type="button"
            class="catalog-add add-item"
            :aria-label="'Добавить товар в «' + category.name + '»'"
            :disabled="disabled"
            @click="emit('createProduct')"
          >
            <span class="full">Добавить товар</span>
            <span class="short">Товар</span>
          </button>
        </div>
      </th>
    </tr>
    <tr v-if="!category.products.length">
      <td class="missing" colspan="3">Нет товаров</td>
    </tr>
  </tbody>
  <tbody
    v-for="item in category.products"
    :key="item.id"
    class="record"
    :aria-label="item.name"
  >
    <tr v-for="(price, index) in item.prices" :key="price.id">
      <th v-if="!index" scope="rowgroup" :rowspan="item.prices.length">
        <CatalogRowAction
          :name="item.name"
          :label="'Редактировать товар «' + item.name + '»'"
          :disabled="disabled"
          @edit="emit('editProduct', item.id)"
        />
      </th>
      <template v-if="price.amount">
        <td class="size">{{ price.size || "—" }}</td>
        <td class="price">
          <span :class="{ linked: price.size }">{{ price.amount }}</span>
        </td>
      </template>
      <td v-else class="missing" colspan="2">Цена не задана</td>
    </tr>
  </tbody>
</template>

<script setup lang="ts">
import CatalogRowAction from "./CatalogRowAction.vue";
import { CATALOG_ASSETS } from "./CatalogMenu.constants";
import type { CatalogGroupProps } from "./CatalogMenu.types";

defineProps<CatalogGroupProps>();
const emit = defineEmits<{
  edit: [];
  createProduct: [];
  editProduct: [id: string];
}>();
</script>

<style scoped>
/* У категории своя строка с одним действием добавления и одним редактирования. */
.category th {
  padding: 0;
  background: var(--color-background);
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 4px var(--cell);
}
.name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
  min-height: var(--control-size);
  padding-block: 5px;
  color: var(--color-foreground);
  text-align: left;
  font-size: 15px;
  line-height: 21px;
  letter-spacing: -0.2px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 6px;
}
.name span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.name img {
  width: 16px;
  flex: none;
  filter: grayscale(1);
  opacity: 0.7;
}
.name:enabled:is(:hover, :focus-visible) {
  color: var(--color-primary);
}
.name:enabled:is(:hover, :focus-visible) img {
  opacity: 1;
  filter: none;
}
button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.bar .catalog-add.add-item {
  flex: none;
  min-height: var(--compact-size);
  padding: 6px 10px;
  font-size: 13px;
  background: var(--color-surface);
}
.short {
  display: none;
}
.record th {
  padding: 0 10px 0 calc(var(--cell) + 14px);
}
.size,
.price {
  text-align: right;
  padding-block: 3px;
  font-variant-numeric: tabular-nums;
}
.size {
  color: var(--color-foreground-muted);
}
.price {
  font-weight: 600;
  --dot-spacing: 6px;
  padding-inline: var(--dot-spacing) var(--action);
}
.linked {
  display: flex;
  align-items: baseline;
  gap: var(--dot-spacing);
}
.linked::before {
  content: "";
  pointer-events: none;
  flex: 1;
  height: 2px;
  background: radial-gradient(
      circle,
      var(--color-foreground-muted) 0.5px,
      transparent 1px
    )
    left bottom / var(--dot-spacing) 100% round no-repeat;
  opacity: 0.7;
}
.record tr:first-child td {
  padding-top: 11px;
}
.record tr:last-child td {
  padding-bottom: 11px;
}
.missing {
  color: var(--color-foreground-muted);
  font-weight: 400;
  font-size: 13px;
  padding: 13px var(--cell);
}
@container area (max-width: 480px) {
  .full {
    display: none;
  }
  .short {
    display: inline;
  }
  .record th {
    padding-inline: var(--cell) 5px;
  }
  .bar .catalog-add.add-item {
    padding-inline: 9px;
    min-height: var(--control-size);
  }
  .size {
    font-size: 13px;
  }
  .price {
    --dot-spacing: 4px;
  }
}
</style>
