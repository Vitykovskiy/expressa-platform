<template>
  <div class="tree" role="group" aria-label="Опции">
    <div class="titles">
      <OptionTreeActions :parent="null" :disabled="disabled" @add="add" />
      <span v-if="rows.length">Доплата, ₽</span>
    </div>
    <OptionTreeLevel
      :groups="groups"
      :parent="null"
      :depth="0"
      :disabled="disabled"
      @add="add"
    >
      <template #default="{ node: n }">
        <div
          class="entry"
          :class="{
            folder: n.kind === 'section',
            'drop-before': over === n.key && placement === 'before',
            'drop-in': over === n.key && placement === 'inside',
            'drop-after': over === n.key && placement === 'after',
          }"
          @dragover.prevent="target($event, n)"
          @drop.prevent="drop(n)"
        >
          <div class="fields">
            <button
              v-if="canMove(n)"
              type="button"
              class="catalog-icon-button drag"
              :draggable="!disabled"
              :disabled="disabled"
              :aria-label="'Переместить ' + (n.name || 'строку')"
              :aria-expanded="moveKey === n.key"
              title="Перетащить или выбрать положение"
              @dragstart="start($event, n)"
              @dragend="end"
              @click="moveKey = moveKey === n.key ? '' : n.key"
            >
              <svg viewBox="0 0 22 22" aria-hidden="true">
                <path d="M8 5h.1M14 5h.1M8 11h.1M14 11h.1M8 17h.1M14 17h.1" />
              </svg>
            </button>
            <div class="name">
              <svg
                v-if="n.kind === 'section'"
                class="folder-icon"
                viewBox="0 0 22 20"
                aria-label="Группа"
              >
                <path d="M2 5q0-2 2-2h5l2 3h7q2 0 2 2v8q0 1-2 1H4q-2 0-2-2Z" />
              </svg>
              <input
                :id="'node-' + n.key"
                class="catalog-input"
                :value="n.name"
                :aria-label="
                  n.kind === 'section' ? 'Название группы' : 'Название опции'
                "
                :placeholder="
                  n.kind === 'section' ? 'Название группы' : 'Название опции'
                "
                required
                :disabled="disabled"
                @blur="newKey = ''"
                @input="patch(n, { name: fieldValue($event) })"
              />
            </div>
            <input
              class="catalog-input price"
              :value="n.price"
              :aria-label="'Доплата за ' + (n.name || 'новую строку')"
              inputmode="numeric"
              pattern="[0-9]*"
              :placeholder="inheritedPrice(nodes, n)"
              :title="
                n.parentId
                  ? 'Оставьте пустым для цены группы'
                  : 'Доплата в рублях'
              "
              :disabled="disabled"
              @input="patch(n, { price: fieldValue($event) })"
            />
            <button
              type="button"
              class="catalog-icon-button remove"
              :disabled="disabled"
              :aria-label="
                n.kind === 'section'
                  ? 'Разгруппировать ' + (n.name || 'группу')
                  : 'Убрать ' + (n.name || 'строку')
              "
              :title="n.kind === 'section' ? 'Разгруппировать' : 'Убрать опцию'"
              @click="remove(n)"
            >
              <svg aria-hidden="true" viewBox="0 0 22 22">
                <path d="m5.5 5.5 11 11m0-11-11 11" />
              </svg>
            </button>
          </div>
          <div v-if="moveKey === n.key && canMove(n)" class="move">
            <template v-if="sibling(n, -1) || sibling(n, 1)">
              <button
                type="button"
                :disabled="disabled || !sibling(n, -1)"
                @click="shift(n, -1)"
              >
                ↑ Выше
              </button>
              <button
                type="button"
                :disabled="disabled || !sibling(n, 1)"
                @click="shift(n, 1)"
              >
                ↓ Ниже
              </button>
            </template>
            <CatalogSelect
              v-if="destinations.length > 1"
              class="move-select"
              label="Переместить в группу"
              hide-label
              :disabled="disabled"
              :model-value="n.parentId ?? ''"
              :options="destinations"
              @update:model-value="move(n, $event || null)"
            />
          </div>
        </div>
      </template>
    </OptionTreeLevel>
    <p v-if="nodes.some((n) => n.parentId)" class="help">
      Пустое поле — доплата группы, 0 — бесплатно.
    </p>
    <CatalogSelect
      v-if="defaultOptions.length > 1"
      class="default"
      label="По умолчанию"
      :options="defaultOptions"
      :disabled="disabled"
      :model-value="nodes.find((n) => n.isDefault)?.key ?? ''"
      @update:model-value="setDefault"
    />
    <p v-if="error && !editingNewRow" class="error" role="status">
      {{ error }}
    </p>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import {
  parents,
  orderedNodes,
  groupNodesByParent,
  inheritedPrice,
  nodeError,
} from "../option-tree";
import CatalogSelect from "./CatalogSelect.vue";
import OptionTreeLevel from "./OptionTreeLevel.vue";
import OptionTreeActions from "./OptionTreeActions.vue";
import type { OptionNode } from "../option-tree.types";

const props = defineProps<{
  nodes: readonly OptionNode[];
  disabled: boolean;
  required: boolean;
}>();
const emit = defineEmits<{ change: [nodes: readonly OptionNode[]] }>();
const groups = computed(() => groupNodesByParent(props.nodes));
const rows = computed(() => orderedNodes(props.nodes));
const error = computed(() => nodeError(props.nodes, props.required));

function freeOption(n: OptionNode, nodes: readonly OptionNode[]) {
  return (
    n.kind === "option" && Number(n.price || inheritedPrice(nodes, n)) === 0
  );
}

const free = computed(() =>
  rows.value.filter((n) => n.name.trim() && freeOption(n, props.nodes)),
);
const defaultOptions = computed(() => [
  { value: "", label: "Без выбора" },
  ...free.value.map((o) => ({ value: o.key, label: o.name })),
]);
const newKey = ref("");
const editingNewRow = computed(() => {
  const row = props.nodes.find((node) => node.key === newKey.value);

  return row && (!row.name.trim() || row.kind === "section");
});
const dragged = ref("");
const moveKey = ref("");
const destinations = computed(() => {
  const moving = rows.value.find((n) => n.key === moveKey.value);

  if (!moving) {
    return [];
  }

  return [
    { value: "", label: "Без группы" },
    ...foldersFor(moving).map((folder) => ({
      value: folder.key,
      label: [...parents(props.nodes, folder).reverse(), folder]
        .map((part) => part.name || "Новая группа")
        .join(" / "),
    })),
  ];
});
const over = ref("");
const placement = ref<"before" | "after" | "inside">("before");

function fieldValue(event: Event) {
  const el = event.target;

  return el instanceof HTMLInputElement ? el.value : "";
}

function change(nodes: readonly OptionNode[]) {
  if (!props.disabled) {
    emit(
      "change",
      nodes.map((n) =>
        n.isDefault && !freeOption(n, nodes) ? { ...n, isDefault: false } : n,
      ),
    );
  }
}

function patch(n: OptionNode, fields: Partial<OptionNode>) {
  change(
    props.nodes.map((item) =>
      item.key === n.key ? { ...n, ...fields } : item,
    ),
  );
}

function setDefault(key: string) {
  change(props.nodes.map((n) => ({ ...n, isDefault: n.key === key })));
}

async function add(kind: OptionNode["kind"], parentId: string | null) {
  const key = globalThis.crypto.randomUUID();

  change([
    ...props.nodes,
    { key, kind, name: "", price: "", parentId, isDefault: false },
  ]);
  await nextTick();
  newKey.value = key;
  globalThis.document.getElementById("node-" + key)?.focus();
}

function remove(n: OptionNode) {
  change(
    props.nodes
      .filter((item) => item.key !== n.key)
      .map((item) =>
        item.parentId === n.key
          ? { ...item, parentId: n.parentId, price: item.price || n.price }
          : item,
      ),
  );
}

function foldersFor(n: OptionNode) {
  return rows.value.filter(
    (f) =>
      f.kind === "section" &&
      n.key !== f.key &&
      !parents(props.nodes, f).some((p) => p.key === n.key),
  );
}

function sibling(n: OptionNode, offset: number) {
  const list = groups.value.get(n.parentId) ?? [];

  return list[list.findIndex((item) => item.key === n.key) + offset];
}

function canMove(n: OptionNode) {
  return n.parentId !== null || (groups.value.get(null)?.length ?? 0) > 1;
}

function shift(n: OptionNode, offset: number) {
  const other = sibling(n, offset);

  if (other) {
    move(n, n.parentId, other, offset > 0);
  }
}

function move(
  n: OptionNode,
  parentId: string | null,
  other?: OptionNode,
  after = false,
) {
  if (
    n.key === other?.key ||
    (parentId && !foldersFor(n).some((f) => f.key === parentId))
  ) {
    return;
  }

  const next = rows.value.filter((item) => item.key !== n.key);
  const index = other
    ? next.findIndex((item) => item.key === other.key) + Number(after)
    : next.length;

  next.splice(index, 0, { ...n, parentId });
  change(next);
  moveKey.value = "";
}

function start(event: DragEvent, n: OptionNode) {
  dragged.value = n.key;
  event.dataTransfer?.setData("text/plain", n.key);
}

function target(event: DragEvent, n: OptionNode) {
  if (!dragged.value || !(event.currentTarget instanceof HTMLElement)) {
    return;
  }

  const rect = event.currentTarget.getBoundingClientRect();
  const position = (event.clientY - rect.top) / rect.height;

  over.value = n.key;
  const edge = position < 0.5 ? "before" : "after";

  placement.value =
    n.kind === "section" && position > 0.23 && position < 0.77
      ? "inside"
      : edge;
}

function drop(on: OptionNode) {
  const n = props.nodes.find((row) => row.key === dragged.value);

  if (n && n.key !== on.key) {
    if (placement.value === "inside") {
      move(n, on.key);
    } else {
      move(n, on.parentId, on, placement.value === "after");
    }
  }

  end();
}

function end() {
  dragged.value = "";
  over.value = "";
}
</script>
<style scoped>
.tree {
  --amount: 92px;
  --inset: 0px;
  font-size: 14px;
  min-width: 0;
  margin-inline: calc(-1 * var(--inset));
}
.titles {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 var(--control-size) 12px var(--inset);
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 20px;
  color: var(--color-foreground-muted);
}
.titles span {
  padding-right: 6px;
}
.entry {
  border-radius: var(--radius-control);
}
.fields {
  display: grid;
  grid-template-columns: var(--control-size) minmax(0, 1fr) var(--amount) var(
      --control-size
    );
  align-items: center;
}
.name {
  position: relative;
  grid-column: 2;
  margin-right: 8px;
}
.name:first-child {
  grid-column: 1/3;
  margin-left: var(--inset);
}
.folder .name:first-child {
  margin-left: 10px;
}
.name input {
  width: 100%;
}
.folder .name input {
  padding-left: 38px;
  font-weight: 600;
}
.price {
  width: 100%;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.folder-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  color: var(--color-primary);
  fill: var(--catalog-hover);
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
  pointer-events: none;
}
.fields .drag {
  cursor: grab;
}
.fields .drag svg {
  stroke-width: 3.1;
}
.fields .drag:active {
  cursor: grabbing;
}
.fields .drag[aria-expanded="true"],
.fields .drag:enabled:hover {
  background: var(--catalog-hover);
  color: var(--color-primary);
}
.move {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px var(--control-size) 4px;
}
.move button {
  min-height: var(--control-size);
  padding-inline: 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  color: var(--color-primary);
  font-weight: 500;
  background: var(--color-surface);
  cursor: pointer;
}
.move button:disabled {
  color: var(--color-foreground-muted);
  opacity: var(--opacity-disabled);
  cursor: default;
}
.move button:enabled:hover {
  background: var(--catalog-hover);
}
.move-select {
  flex: 1 1 200px;
}
.tree .default {
  margin: 16px var(--inset) 0;
  padding-top: 16px;
  border-top: 1px solid var(--catalog-line);
  grid-template-columns: minmax(0, 1fr) minmax(0, 230px);
  align-items: center;
}
.help,
.error {
  font-size: 13px;
  line-height: 18px;
  color: var(--color-foreground-muted);
  margin: 10px var(--inset) 0;
}
.error {
  color: var(--color-danger);
}
.drop-before {
  box-shadow: 0 -2px var(--color-primary);
}
.drop-after {
  box-shadow: 0 2px var(--color-primary);
}
.drop-in {
  outline: 2px solid var(--color-primary);
}
@media (max-width: 550px) {
  .tree {
    --inset: 10px;
    --amount: clamp(62px, 18vw, 84px);
  }
  .price {
    padding-inline: 8px;
  }
  .name {
    margin-right: 6px;
  }
  .name input {
    padding-inline: 8px;
  }
  .folder .name input {
    padding-left: 32px;
  }
  .folder-icon {
    left: 8px;
  }
  .titles {
    margin-right: var(--inset);
  }
  .titles span {
    padding-right: 0;
  }
  .tree .default {
    grid-template-columns: minmax(0, 1fr);
  }
  .move {
    padding-inline: 10px;
  }
  .move button {
    flex: 1;
  }
  .move-select {
    flex-basis: 100%;
  }
}
@media (max-width: 370px) {
  .folder-icon {
    display: none;
  }
  .folder .name input {
    padding-inline: 6px;
  }
}
</style>
