<template>
  <table :aria-label="'Товары категории «' + category.name + '»'">
    <thead>
      <tr>
        <th scope="col" aria-label="Товар">
          <button
            class="add-item"
            type="button"
            :aria-label="'Добавить товар в «' + category.name + '»'"
            :disabled="disabled"
            @click="emit('createProduct')"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 2v12M2 8h12" />
            </svg>
            <span class="full">Добавить товар</span>
            <span class="short">Товар</span>
          </button>
        </th>
        <th class="size" scope="col">Размер</th>
        <th class="price" scope="col">Цена</th>
        <th class="action" aria-hidden="true" />
      </tr>
    </thead>
    <tbody v-if="!category.products.length">
      <tr>
        <td class="missing" colspan="4">Нет товаров</td>
      </tr>
    </tbody>
    <CatalogRowAction
      v-for="item in category.products"
      :key="item.id"
      v-slot="{ row: price }"
      :rows="item.prices"
      :name="item.name"
      :label="'Редактировать товар «' + item.name + '»'"
      :disabled="disabled"
      @edit="emit('editProduct', item.id)"
    >
      <template v-if="price.amount">
        <td class="size">{{ price.size || "—" }}</td>
        <td class="price">
          <span :class="{ linked: price.size }">{{ price.amount }}</span>
        </td>
      </template>
      <td v-else class="missing" colspan="2">Цена не задана</td>
    </CatalogRowAction>
  </table>
</template>

<script setup lang="ts">
import CatalogRowAction from "./CatalogRowAction.vue";
import type { CatalogGroupProps } from "./CatalogMenu.types";

defineProps<CatalogGroupProps>();
const emit = defineEmits<{
  createProduct: [];
  editProduct: [id: string];
}>();
</script>

<style scoped>
.add-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--color-primary);
  min-height: var(--control-size);
  font-weight: 500;
  cursor: pointer;
  border-radius: 4px;
}
.add-item svg {
  width: 16px;
  flex: none;
  stroke: currentColor;
  stroke-width: 1.6;
}
.add-item:focus-visible {
  outline: 2px solid var(--color-primary);
}
.add-item:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.short {
  display: none;
}
.size,
.price {
  text-align: right;
  padding-block: 3px;
  font-variant-numeric: tabular-nums;
}
.size {
  width: 24%;
  color: var(--color-foreground-muted);
}
.price {
  width: 102px;
}
td.price {
  font-weight: 600;
}
.linked {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.linked::before {
  content: "";
  flex: 1;
  height: 2px;
  background: radial-gradient(
      circle,
      var(--color-foreground-muted) 0.5px,
      transparent 1px
    )
    left bottom / 6px 100% repeat-x;
  opacity: 0.7;
}
:deep(.record tr:first-child) td:not(.edit) {
  padding-top: 11px;
}
:deep(.record tr:last-child) td:not(.edit) {
  padding-bottom: 11px;
}
.missing {
  color: var(--color-foreground-muted);
  text-align: center;
  padding: 13px var(--cell);
}
@container area (max-width: 480px) {
  .full {
    display: none;
  }
  .short {
    display: inline;
  }
  .price {
    width: clamp(74px, 33cqi - var(--action), 92px);
  }
  .size {
    width: clamp(52px, 25cqi - 32px, 82px);
  }
}
</style>
