<template>
  <section class="catalog-menu" aria-label="Меню">
    <OperationsPageHeader class="catalog-menu__title" title="Меню">
      <template #actions>
        <p v-if="hasGroups" class="catalog-menu__summary">
          {{ props.summary }}
        </p>
      </template>
    </OperationsPageHeader>
    <div v-if="!props.readFailure" class="catalog-menu__actions">
      <OperationsButton
        label="Добавить категорию"
        :disabled="cannotCreateCategory"
        @click="emit('createCategory')"
      />
      <OperationsButton
        class="catalog-menu__add-product"
        label="Добавить товар / опцию"
        kind="secondary"
        :disabled="cannotCreateProduct"
        @click="emit('createProduct')"
      />
    </div>
    <OperationsSkeleton
      v-if="props.loading && props.readFailure !== 'offline'"
      class="catalog-menu__skeleton"
      label="Загрузка меню"
      v-bind="SKELETON_SHAPES.rows"
    />
    <OperationsScreenState
      v-else-if="props.readFailure"
      :read-failure="props.readFailure"
      description="Не удалось загрузить меню. Попробуйте ещё раз."
      :action-disabled="props.loading"
      announce
      @action="emit('retry')"
    />
    <template v-else-if="hasGroups">
      <section
        v-if="hasCategories"
        class="catalog-menu__section"
        aria-label="Основное меню"
      >
        <h2>ОСНОВНОЕ МЕНЮ</h2>
        <div class="catalog-menu__groups">
          <CatalogGroup
            v-for="group in props.categories"
            :key="group.id"
            :group="group"
            :disabled="props.disabled"
            @edit="emit('editCategory', $event)"
            @edit-item="emit('editProduct', $event)"
          />
        </div>
      </section>
      <section
        v-if="hasOptionGroups"
        class="catalog-menu__section"
        aria-label="Группы опций"
      >
        <h2>ГРУППЫ ОПЦИЙ</h2>
        <div class="catalog-menu__groups">
          <CatalogGroup
            v-for="group in props.optionGroups"
            :key="group.id"
            :group="group"
            :disabled="props.disabled"
            @edit="emit('editOptionGroup', $event)"
            @edit-item="emit('editProduct', $event)"
          />
        </div>
      </section>
    </template>
    <OperationsScreenState
      v-else
      :icon="CATALOG_ASSETS.empty"
      title="Меню пусто"
    />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import OperationsScreenState from "../../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../../shared/ui/operations/OperationsSkeleton.constants";
import OperationsPageHeader from "../../../shared/ui/operations/OperationsPageHeader.vue";
import CatalogGroup from "./CatalogGroup.vue";
import { CATALOG_ASSETS } from "./CatalogMenu.constants";
import type { CatalogMenuEmits, CatalogMenuProps } from "./CatalogMenu.types";

const props = defineProps<CatalogMenuProps>();
const emit = defineEmits<CatalogMenuEmits>();

const hasCategories = computed(() => props.categories.length > 0);
const hasOptionGroups = computed(() => props.optionGroups.length > 0);
const hasGroups = computed(() => hasCategories.value || hasOptionGroups.value);

const cannotCreateCategory = computed(
  () => props.disabled || props.loading || props.readFailure !== null,
);

const cannotCreateProduct = computed(
  () => cannotCreateCategory.value || !hasGroups.value,
);
</script>

<style scoped>
.catalog-menu {
  max-width: 1008px;
  padding: 24px;
  color: var(--color-foreground);
  font-family: Inter, sans-serif;
}
.catalog-menu__summary {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
  line-height: 20px;
}
.catalog-menu__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  padding: 16px 0 12px;
}
.catalog-menu__add-product {
  min-width: 145px;
}
.catalog-menu__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 16px;
}
.catalog-menu__section h2 {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.catalog-menu__groups {
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
}
.catalog-menu__skeleton {
  margin-top: 16px;
}
@media (max-width: 767px) {
  .catalog-menu {
    min-height: 100%;
    max-width: none;
    padding: 0 16px 16px;
    background: var(--color-background);
  }
  .catalog-menu__title {
    position: sticky;
    z-index: 1;
    top: 0;
    margin: 0 -16px;
  }
  .catalog-menu__summary {
    display: none;
  }
  .catalog-menu__add-product {
    min-width: 155px;
  }
}
</style>
