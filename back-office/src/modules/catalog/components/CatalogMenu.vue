<template>
  <section ref="menu" class="catalog-menu" aria-label="Меню">
    <div class="toolbar">
      <OperationsPageHeader title="Меню" />
      <div v-if="showTools" class="tools">
        <div
          ref="lookup"
          class="lookup"
          :class="{ filled: query }"
          @keydown.esc="search('')"
        >
          <OperationsInput
            type="search"
            label="Поиск по меню"
            hide-label
            placeholder="Поиск по меню"
            autocomplete="off"
            :model-value="query"
            @update:model-value="search"
          />
          <button
            v-if="query"
            class="clear"
            type="button"
            aria-label="Очистить поиск"
            @click="clearSearch"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M5 15 15 5" />
            </svg>
          </button>
        </div>
        <CatalogSelect
          v-if="destinations.length"
          class="jump"
          label="Перейти к категории"
          hide-label
          placeholder="К категории"
          model-value=""
          :options="destinations"
          navigation
          :disabled="false"
          @update:model-value="jump"
        />
      </div>
    </div>
    <OperationsSkeleton
      v-if="props.loading && props.readFailure !== 'offline'"
      class="skeleton"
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
    <div v-else class="overview">
      <div v-if="noMatches" class="nothing" role="status">
        <h2>Ничего не найдено</h2>
      </div>
      <section
        v-if="!filtering || visible.categories.length"
        class="area"
        aria-label="Категории товаров"
      >
        <header>
          <h2>Категории товаров</h2>
          <button
            class="catalog-add"
            type="button"
            aria-label="Добавить категорию товаров"
            :disabled="props.disabled"
            @click="emit('createCategory')"
          >
            Добавить
          </button>
        </header>
        <div class="frame">
          <p v-if="!visible.categories.length" class="placeholder">
            Нет категорий товаров
          </p>
          <table v-else aria-label="Категории товаров">
            <thead>
              <tr>
                <th scope="col">Товар</th>
                <th class="size" scope="col">Размер</th>
                <th class="price" scope="col">Цена</th>
              </tr>
            </thead>
            <CatalogGroup
              v-for="category in visible.categories"
              :key="category.id"
              :anchor="anchor('product', category.id)"
              :category="category"
              :disabled="props.disabled"
              @edit="emit('editCategory', category.id)"
              @create-product="emit('createProduct', category.id)"
              @edit-product="
                emit('editProduct', { id: $event, kind: 'product' })
              "
            />
          </table>
        </div>
      </section>
      <section
        v-if="!filtering || visible.optionGroups.length"
        ref="optionsTable"
        class="area option-area"
        :class="{ pinned: optionsFit }"
        aria-label="Категории опций"
      >
        <header>
          <h2>Категории опций</h2>
          <button
            class="catalog-add"
            type="button"
            aria-label="Добавить категорию опций"
            :disabled="props.disabled"
            @click="emit('createGroup')"
          >
            Добавить
          </button>
        </header>
        <div class="frame">
          <p v-if="!visible.optionGroups.length" class="placeholder">
            Нет категорий опций
          </p>
          <table v-else aria-label="Категории опций">
            <thead>
              <tr>
                <th scope="col">Название</th>
                <th class="count" scope="col">Вариантов</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="group in visible.optionGroups"
                :id="anchor('option', group.id)"
                :key="group.id"
                class="record"
                tabindex="-1"
              >
                <th scope="row">
                  <CatalogRowAction
                    :name="group.name"
                    :label="
                      'Редактировать категорию опций «' + group.name + '»'
                    "
                    :disabled="props.disabled"
                    @edit="emit('editOptionGroup', group.id)"
                  />
                </th>
                <td class="count">{{ group.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  watchPostEffect,
  ref,
  useId,
  useTemplateRef,
} from "vue";
import OperationsPageHeader from "../../../shared/ui/operations/OperationsPageHeader.vue";
import OperationsScreenState from "../../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../../shared/ui/operations/OperationsSkeleton.vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import { SKELETON_SHAPES } from "../../../shared/ui/operations/OperationsSkeleton.constants";
import { filterCatalog } from "../catalog.mapper";
import CatalogSelect from "./CatalogSelect.vue";
import CatalogGroup from "./CatalogGroup.vue";
import CatalogRowAction from "./CatalogRowAction.vue";
import type { CatalogMenuProps, CatalogMenuEmits } from "./CatalogMenu.types";

const props = defineProps<CatalogMenuProps>();
const emit = defineEmits<CatalogMenuEmits>();
const prefix = useId();
const query = ref("");
const menu = useTemplateRef<HTMLElement>("menu");
const lookup = useTemplateRef<HTMLElement>("lookup");
const optionsTable = useTemplateRef<HTMLElement>("optionsTable");
const filtering = computed(() => !!query.value.trim());
const scrollable = ref(false);
const optionsFit = ref(false);

watchPostEffect((onCleanup) => {
  const content = menu.value;
  const viewport = content?.parentElement;
  const options = optionsTable.value;

  if (!content || !viewport) {
    return;
  }

  const observer = new ResizeObserver(() => {
    // При вводе поле поиска не должно сдвигаться вслед за числом результатов.
    if (!filtering.value) {
      scrollable.value = content.offsetHeight > viewport.clientHeight;
    }

    // Оставляем место для панели сверху и отступа внизу. Высокая таблица
    // прокручивается вместе со страницей, без вложенной области прокрутки.
    optionsFit.value =
      !!options && options.offsetHeight + 110 <= viewport.clientHeight;
  });

  observer.observe(content);
  observer.observe(viewport);
  if (options) {
    observer.observe(options);
  }

  onCleanup(() => observer.disconnect());
});

const visible = computed(() => filterCatalog(props, query.value));
const noMatches = computed(
  () =>
    filtering.value &&
    !visible.value.categories.length &&
    !visible.value.optionGroups.length,
);
const showTools = computed(
  () =>
    !props.loading &&
    !props.readFailure &&
    Boolean(props.categories.length || props.optionGroups.length),
);

function anchor(kind: "product" | "option", id: string) {
  return prefix + "-" + kind + "-" + id;
}

const destinations = computed(() => {
  if (
    !scrollable.value ||
    props.categories.length + props.optionGroups.length < 2
  ) {
    return [];
  }

  const products = props.categories.map((group) => ({
    label: group.name,
    value: anchor("product", group.id),
  }));
  const options = props.optionGroups.map((group) => ({
    label: group.name,
    value: anchor("option", group.id),
  }));

  return [
    ...(products.length
      ? [
          { label: "Категории товаров", value: "products", disabled: true },
          ...products,
        ]
      : []),
    ...(options.length
      ? [
          { label: "Категории опций", value: "options", disabled: true },
          ...options,
        ]
      : []),
  ];
});

function search(text: string) {
  query.value = text;
  emit("scrollTop");
}

function clearSearch() {
  search("");
  lookup.value?.querySelector("input")?.focus();
}

async function jump(id: string) {
  query.value = "";
  await nextTick();
  const row = globalThis.document.getElementById(id);

  row?.focus({ preventScroll: true });
  if (row) {
    row.scrollIntoView({
      block: optionsTable.value?.contains(row) ? "nearest" : "start",
    });
  }
}
</script>

<style scoped>
/* Сетка зависит от доступного места после сайдбара. У таблиц собственные
   размеры колонок для суммы, произвольного размера и действия строки. */
.catalog-menu {
  max-width: 1480px;
  padding: 0 clamp(24px, 2.25vw, 40px) 40px;
  margin-inline: auto;
  container: menu / inline-size;
  color: var(--color-foreground);
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 2;
  gap: 12px;
  background: var(--color-surface);
  padding: 20px 0;
}
.tools {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(506px, 78%);
  justify-content: flex-end;
}
.lookup {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: 346px;
}
.jump {
  width: 160px;
  flex: none;
}
.clear {
  position: absolute;
  inset: 0 0 0 auto;
  width: var(--control-size);
  display: grid;
  place-items: center;
  color: var(--color-foreground-muted);
  cursor: pointer;
  border-radius: var(--radius-control);
}
.clear svg {
  width: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
}
.clear:hover {
  color: var(--color-primary);
}
.overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 24px;
  padding-top: 6px;
}
.area {
  container: area / inline-size;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
h2 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.32px;
  line-height: 24px;
}
button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.frame {
  --cell: 18px;
  --action: 54px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  overflow: hidden;
  background: var(--color-surface);
}
.nothing,
.placeholder {
  text-align: center;
  padding: 32px 14px;
}
.placeholder {
  color: var(--color-foreground-muted);
  font-size: 14px;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 14px;
  line-height: 20px;
}
thead th {
  font-size: 13px;
  font-weight: 500;
  color: var(--color-foreground-muted);
  padding-block: 12px;
  text-align: left;
}
thead th:first-child,
.record th {
  padding-left: var(--cell);
}
.size,
.price,
.count {
  text-align: right;
}
.size {
  width: 24%;
}
.price {
  width: 156px;
  padding-right: var(--action);
}
.count {
  width: 146px;
  padding-right: var(--action);
  font-variant-numeric: tabular-nums;
}
@container menu (min-width: 890px) {
  .overview:has(.area + .area) {
    grid-template-columns: minmax(0, 1.85fr) minmax(320px, 1fr);
    gap: clamp(24px, 2.2vw, 40px);
  }
  .area:only-child {
    max-width: 920px;
  }
  .area + .option-area.pinned {
    position: sticky;
    top: 90px;
  }
  .option-area:only-child {
    max-width: 520px;
  }
}
@container area (max-width:480px) {
  .frame {
    --cell: 12px;
    --action: 40px;
  }
  .count {
    width: 118px;
  }
  .price {
    width: clamp(114px, 33cqi, 132px);
  }
  .size {
    width: clamp(52px, 25cqi - 32px, 82px);
  }
  header .catalog-add {
    min-height: var(--control-size);
    padding: 7px 10px;
    gap: 6px;
    font-size: 13px;
  }
}
@media (max-width: 767px) {
  .catalog-menu {
    padding: 0 16px 24px;
  }
  .toolbar {
    display: block;
    padding: 0;
    background: var(--color-background);
    margin: 0 -16px;
  }
  .tools {
    padding: 12px 16px 6px;
    gap: 8px;
    width: 100%;
  }
  .lookup {
    max-width: none;
  }
  .jump {
    width: 136px;
  }
  h2 {
    font-size: 16px;
    line-height: 22px;
  }
  .overview {
    padding-top: 6px;
    gap: 18px;
  }
  header {
    margin-bottom: 8px;
  }
}
</style>
