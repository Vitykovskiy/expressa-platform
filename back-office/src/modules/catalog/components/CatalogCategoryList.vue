<template>
  <div ref="list" class="categories" @keydown.esc="cancel">
    <span class="announcement" role="status">{{ announcement }}</span>
    <section
      v-for="(category, index) in categories"
      :key="category.id"
      class="category"
      :class="{ dragging: drag?.from === index }"
      :style="rowStyle(index)"
    >
      <div class="bar" :class="{ expanded: isOpen(category.id) }">
        <button
          v-if="canMove"
          class="grip"
          type="button"
          :aria-label="'Переместить категорию «' + category.name + '»'"
          :aria-expanded="menu === category.id"
          :aria-disabled="disabled"
          aria-keyshortcuts="ArrowUp ArrowDown"
          title="Перетащить или выбрать положение"
          @pointerdown="!disabled && start($event, index)"
          @click="!disabled && toggleMenu($event, category.id)"
          @keydown.up.prevent="move(index, index - 1)"
          @keydown.down.prevent="move(index, index + 1)"
        >
          <svg viewBox="0 0 22 22" aria-hidden="true">
            <circle cx="8" cy="5" r="1.6" />
            <circle cx="14" cy="5" r="1.6" />
            <circle cx="8" cy="11" r="1.6" />
            <circle cx="14" cy="11" r="1.6" />
            <circle cx="8" cy="17" r="1.6" />
            <circle cx="14" cy="17" r="1.6" />
          </svg>
        </button>
        <button
          class="toggle"
          type="button"
          :aria-expanded="isOpen(category.id)"
          @click="toggle(category.id)"
        >
          <span class="summary">
            <span class="name">{{ category.name }}</span>
            <span class="count">{{
              productCount(category.products.length)
            }}</span>
          </span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5 8 5 5 5-5" />
          </svg>
        </button>
        <button
          class="edit"
          type="button"
          :aria-label="'Редактировать категорию «' + category.name + '»'"
          :disabled="disabled"
          @click="editCategory(category.id)"
        >
          <img :src="CATALOG_ASSETS.edit" alt="" />
        </button>
      </div>
      <div v-if="menu === category.id" class="moves">
        <button
          type="button"
          :disabled="!index"
          @click="move(index, index - 1)"
        >
          ↑ Выше
        </button>
        <button
          type="button"
          :disabled="index === categories.length - 1"
          @click="move(index, index + 1)"
        >
          ↓ Ниже
        </button>
      </div>
      <CatalogGroup
        v-if="isOpen(category.id)"
        :category="category"
        :disabled="disabled"
        @create-product="emit('createProduct', category.id)"
        @edit-product="emit('editProduct', $event)"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useUpdateBlocker } from "../../../shared/useUpdateBlocker";
import CatalogGroup from "./CatalogGroup.vue";
import { CATALOG_ASSETS } from "./CatalogMenu.constants";
import type { CategoryListEmits, CategoryListProps } from "./CatalogMenu.types";
import { useCatalogRowMove } from "./useCatalogRowMove";

const props = defineProps<CategoryListProps>();
const emit = defineEmits<CategoryListEmits>();
const list = useTemplateRef<HTMLElement>("list");
const expanded = ref(new Set<string>());
const collapsedMatches = ref(new Set<string>());
const announcement = ref("");
const plurals = new Intl.PluralRules("ru");
const canMove = computed(() => !props.query && props.categories.length > 1);
const { drag, menu, rowStyle, start, toggleMenu, cancel } = useCatalogRowMove(
  move,
  {
    list: ".categories",
    rows: ".category",
    viewport: ".catalog-page",
    sticky: ".toolbar",
  },
);

useUpdateBlocker(() => drag.value !== null);

function productCount(count: number) {
  const form = plurals.select(count);

  if (form === "one") {
    return count + " товар";
  }

  return count + (form === "few" ? " товара" : " товаров");
}

function editCategory(id: string) {
  cancel();
  emit("editCategory", id);
}

function isOpen(id: string) {
  return props.query ? !collapsedMatches.value.has(id) : expanded.value.has(id);
}

function toggle(id: string) {
  cancel();
  const changes = props.query ? collapsedMatches.value : expanded.value;

  if (changes.has(id)) {
    changes.delete(id);
  } else {
    changes.add(id);
  }
}

function move(from: number, to: number) {
  const category = props.categories[from];

  if (
    !canMove.value ||
    props.disabled ||
    !category ||
    !props.categories[to] ||
    from === to
  ) {
    return;
  }

  cancel();
  const ids = props.categories.map(({ id }) => id);

  ids.splice(from, 1);
  ids.splice(to, 0, category.id);
  emit("reorder", ids);
  announcement.value =
    category.name + ", позиция " + (to + 1) + " из " + ids.length;
  void nextTick(() => {
    const grip = list.value?.querySelectorAll<HTMLButtonElement>(".grip")[to];

    grip?.focus({ preventScroll: true });
    grip?.scrollIntoView({ block: "nearest" });
  });
}

watch(
  () => props.query,
  () => {
    collapsedMatches.value.clear();
    cancel();
  },
);

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) {
      cancel();
    }
  },
);
</script>

<style scoped>
.categories {
  position: relative;
}
.announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
}
.category {
  position: relative;
  background: var(--color-surface);
}
.category + .category {
  border-top: 1px solid var(--catalog-line);
}
.bar {
  position: relative;
  display: flex;
  align-items: center;
  padding: 2px 0 2px calc(var(--cell) - 8px);
}
.expanded {
  background: var(--color-background);
}
button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--control-size);
  color: var(--color-foreground-muted);
  cursor: pointer;
  border-radius: var(--radius-control);
}
button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
button:disabled,
button[aria-disabled="true"] {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.grip {
  flex: none;
  width: var(--control-size);
  margin-inline-start: -4px;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
}
.grip svg {
  width: 22px;
  fill: currentColor;
  pointer-events: none;
}
.toggle {
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 12px 0 12px 8px;
}
.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1;
  min-width: 0;
  gap: 10px;
  margin-right: calc(var(--control-size) + 8px);
}
.name {
  font-weight: 600;
  font-size: 15px;
  line-height: 21px;
  letter-spacing: -0.2px;
  color: var(--color-foreground);
  overflow-wrap: anywhere;
}
.count {
  flex: none;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
}
.toggle svg {
  width: 20px;
  margin-inline: 12px var(--cell);
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.expanded .toggle svg {
  transform: rotate(180deg);
  color: var(--color-primary);
}
.edit {
  position: absolute;
  right: calc(var(--cell) + 32px);
  width: var(--control-size);
}
.edit img {
  width: 17px;
  filter: grayscale(1);
  opacity: 0.7;
}
.grip[aria-expanded="true"],
.dragging .grip {
  color: var(--color-primary);
}
@media (hover: hover) {
  .edit:enabled:hover img {
    filter: none;
    opacity: 1;
  }
  .grip:hover,
  .toggle:hover .name {
    color: var(--color-primary);
  }
}
.dragging {
  z-index: 1;
  box-shadow: 0 6px 18px #11132924;
  cursor: grabbing;
}
.dragging .bar {
  background: var(--catalog-tint);
}
.dragging .grip {
  cursor: grabbing;
}
.moves {
  display: flex;
  gap: 8px;
  padding: 4px var(--cell) 12px;
}
.moves button {
  flex: 1;
  font-weight: 500;
  font-size: 14px;
  background: var(--catalog-tint);
  color: var(--color-primary);
}
@container area (max-width: 480px) {
  .toggle {
    padding: 9px 0 9px 4px;
  }
  .summary {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    margin-right: var(--control-size);
  }
  .count {
    font-size: 12px;
    line-height: 16px;
  }
}
</style>
