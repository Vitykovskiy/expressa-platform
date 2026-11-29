<template>
  <section
    v-if="category"
    class="menu-group"
    :aria-labelledby="`menu-group-${category.id}`"
  >
    <header class="menu-group__header">
      <ui-icon-btn
        class="menu-group__back"
        type="button"
        aria-label="Назад"
        @click="returnToMenu"
      >
        <ArrowLeft aria-hidden="true" :size="18" :stroke-width="2.5" />
      </ui-icon-btn>
      <h1
        :id="`menu-group-${category.id}`"
        class="menu-group__title"
        tabindex="-1"
      >
        {{ category.name }}
      </h1>
    </header>

    <ul
      v-if="category.products.length"
      ref="productGrid"
      class="menu-group__grid"
      :aria-label="`Товары категории ${category.name}`"
    >
      <li v-for="product in category.products" :key="product.id">
        <product-card :product="product" @select="selectProduct" />
      </li>
    </ul>
    <div v-else class="menu-group__empty" role="status">
      <p class="menu-group__empty-title">В этой категории пока нет товаров</p>
      <p class="menu-group__empty-description">
        Выберите другую категорию в меню.
      </p>
      <ui-btn
        type="button"
        class="menu-group__empty-action"
        @click="returnToMenu"
      >
        К категориям
      </ui-btn>
    </div>
  </section>
  <section v-else class="menu-group menu-group--missing" aria-live="polite">
    <p>Категория не найдена</p>
  </section>
</template>

<script setup lang="ts">
import { useTemplateRef } from "vue";
import { ArrowLeft } from "lucide-vue-next";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import ProductCard from "./ProductCard.vue";
import type {
  MenuGroupScrollHandle,
  MenuGroupScreenEmits,
  MenuGroupScreenProps,
} from "./MenuGroupScreen.types";

defineProps<MenuGroupScreenProps>();

const emit = defineEmits<MenuGroupScreenEmits>();
const productGrid = useTemplateRef<HTMLUListElement>("productGrid");

defineExpose<MenuGroupScrollHandle>({ getScrollTop, restoreScrollTop });

function getScrollTop(): number {
  return productGrid.value?.scrollTop ?? 0;
}

function restoreScrollTop(scrollTop: number): void {
  if (productGrid.value) {
    productGrid.value.scrollTop = scrollTop;
  }
}

function selectProduct(productId: string): void {
  emit("selectProduct", productId);
}

function returnToMenu(): void {
  emit("returnToMenu");
}
</script>

<style scoped lang="scss">
.menu-group {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  color: var(--customer-text);
}
.menu-group__header {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--customer-space-9);
  padding: var(--customer-space-11) var(--customer-space-9);
}
.menu-group__back {
  flex: none;
}
.menu-group__title {
  min-width: 0;
  margin: 0;
  color: var(--customer-text);
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
  overflow-wrap: anywhere;
}
.menu-group__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: var(--customer-space-8);
  width: 100%;
  min-height: 0;
  margin: 0;
  padding: 0 var(--customer-space-9) var(--customer-space-9);
  overflow-y: auto;
  list-style: none;
}
.menu-group__grid > li {
  min-width: 0;
}
.menu-group__empty {
  display: grid;
  gap: var(--customer-space-5);
  justify-items: start;
  overflow-y: auto;
  padding: var(--customer-space-12) var(--customer-space-9);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius);
  box-shadow: var(--customer-shadow-card-raised);
}
.menu-group__empty-title,
.menu-group__empty-description {
  margin: 0;
}
.menu-group__empty-title {
  font-size: var(--customer-font-size-xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-compact);
}
.menu-group__empty-description {
  color: var(--customer-color-text-muted-on-surface);
  font-size: var(--customer-font-size-base);
  line-height: var(--customer-line-height-normal);
}
.menu-group__empty-action {
  margin-top: var(--customer-space-3);
}
.menu-group--missing {
  align-items: center;
  justify-content: center;
  padding-top: var(--customer-space-16);
  padding-bottom: var(--customer-space-16);
  color: var(--customer-color-text-muted-on-brand);
}
@media (min-width: 768px) {
  .menu-group__empty {
    width: calc(100% - var(--customer-space-16) * 2);
    max-width: var(--customer-size-content-detail);
    margin-right: auto;
    margin-left: auto;
  }
}
@media (min-width: 1024px) {
  .menu-group__header,
  .menu-group__grid {
    padding-right: 0;
    padding-left: 0;
  }
}
</style>
