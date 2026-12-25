<template>
  <div
    ref="tree"
    class="tree"
    role="group"
    aria-label="Опции"
    @keydown.esc="closeMoveMenu"
  >
    <div class="toolbar">
      <h3>Варианты</h3>
      <OptionTreeActions :parent="null" :disabled="disabled" @add="add" />
    </div>
    <div class="frame">
      <table aria-label="Опции и группы">
        <thead>
          <tr>
            <th scope="col" class="name-heading">Название</th>
            <th scope="col" class="amount"><span>Доплата, ₽</span></th>
            <th class="action" aria-label="Действия" scope="col" />
          </tr>
        </thead>
        <tbody v-if="!visibleRows.length">
          <tr>
            <td class="empty" colspan="3">Нет опций</td>
          </tr>
        </tbody>
        <tbody
          v-for="row in visibleRows"
          :id="'option-item-' + row.node.key"
          :key="row.node.key"
          :class="rowClasses(row)"
        >
          <tr class="entry">
            <td class="label">
              <span
                v-if="target?.lineKey === row.node.key"
                class="insertion"
                :class="target.side"
                :style="{ '--depth': target.depth }"
                aria-hidden="true"
              />
              <OptionTreeLevel
                :row="row"
                :disabled="disabled"
                @toggle="toggleGroup(row.node.key)"
                @blur="newKey = ''"
                @change="patch(row.node, { name: $event })"
              >
                <template #grip>
                  <button
                    v-if="canMove(row.node)"
                    type="button"
                    class="catalog-icon-button drag"
                    :disabled="disabled"
                    :aria-label="'Переместить ' + (row.node.name || 'строку')"
                    :aria-expanded="moveKey === row.node.key"
                    title="Перетащить или выбрать положение"
                    @pointerdown="start($event, row.node)"
                    @click="toggleMenu($event, row.node.key)"
                    @keydown.up.prevent="shift(row.node, -1)"
                    @keydown.down.prevent="shift(row.node, 1)"
                    @keydown.left.prevent="moveOut(row.node)"
                  >
                    <svg viewBox="0 0 22 22" aria-hidden="true">
                      <path
                        d="M8 5h.1M14 5h.1M8 11h.1M14 11h.1M8 17h.1M14 17h.1"
                      />
                    </svg>
                  </button>

                  <span v-else class="grip-space" aria-hidden="true" />
                </template>
              </OptionTreeLevel>
            </td>
            <td class="amount">
              <input
                :id="'price-' + row.node.key"
                class="catalog-input price"
                :value="row.node.price"
                :aria-label="
                  (row.node.kind === 'section'
                    ? 'Доплата группы '
                    : 'Доплата за ') +
                  (row.node.name || 'новую строку') +
                  ', ₽'
                "
                inputmode="numeric"
                pattern="[0-9]*"
                :placeholder="row.inheritedPrice"
                :title="row.priceHint"
                :aria-describedby="
                  row.priceHint ? 'hint-' + row.node.key : undefined
                "
                :disabled="disabled"
                @input="patch(row.node, { price: fieldValue($event) })"
              />
              <span v-if="row.priceHint" :id="'hint-' + row.node.key" hidden>{{
                row.priceHint
              }}</span>
            </td>
            <td class="action">
              <OptionTreeActions
                v-if="row.node.kind === 'section'"
                :parent="row.node"
                :disabled="disabled"
                @add="add"
                @ungroup="remove"
              />
              <button
                v-else
                type="button"
                class="catalog-icon-button remove"
                :disabled="disabled"
                :aria-label="'Убрать ' + (row.node.name || 'строку')"
                title="Убрать опцию"
                @click="remove(row.node)"
              >
                <svg aria-hidden="true" viewBox="0 0 22 22">
                  <path d="m5.5 5.5 11 11m0-11-11 11" />
                </svg>
              </button>
            </td>
          </tr>
          <tr v-if="moveKey === row.node.key && canMove(row.node)">
            <td colspan="3">
              <div class="move">
                <button
                  v-if="row.node.parentId"
                  class="outdent"
                  type="button"
                  :disabled="disabled"
                  @click="moveOut(row.node)"
                >
                  ← Из группы
                </button>
                <template v-if="sibling(row.node, -1) || sibling(row.node, 1)">
                  <button
                    type="button"
                    :disabled="disabled || !sibling(row.node, -1)"
                    @click="shift(row.node, -1)"
                  >
                    ↑ Выше
                  </button>
                  <button
                    type="button"
                    :disabled="disabled || !sibling(row.node, 1)"
                    @click="shift(row.node, 1)"
                  >
                    ↓ Ниже
                  </button>
                </template>
                <CatalogSelect
                  v-if="
                    destinations.some(
                      (d) => d.value && d.value !== row.node.parentId,
                    )
                  "
                  class="move-select"
                  label="Переместить в группу"
                  hide-label
                  :disabled="disabled"
                  :model-value="row.node.parentId ?? ''"
                  :options="destinations"
                  @update:model-value="
                    move(row.node, { parentId: $event || null, beforeId: null })
                  "
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-if="dragged"
      class="preview"
      :style="{ top: previewTop + 'px' }"
      aria-hidden="true"
    >
      <strong>{{ dragged.name || "Новая строка" }}</strong>
      <span>{{ target?.description ?? "Без изменений" }}</span>
    </div>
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
import { computed, nextTick, ref, useTemplateRef } from "vue";
import {
  parents,
  orderedNodes,
  groupNodesByParent,
  inheritedPrice,
  nodeError,
} from "../option-tree";
import CatalogSelect from "./CatalogSelect.vue";
import OptionTreeLevel from "./OptionTreeLevel.vue";
import { visibleOptionRows } from "./option-tree-placement";
import OptionTreeActions from "./OptionTreeActions.vue";
import { useOptionTreeDrag } from "./useOptionTreeDrag";
import type { OptionNode } from "../option-tree.types";
import type { OptionPlacement, OptionTreeRow } from "./OptionTreeLevel.types";

const props = defineProps<{
  nodes: readonly OptionNode[];
  disabled: boolean;
  required: boolean;
}>();
const emit = defineEmits<{ change: [nodes: readonly OptionNode[]] }>();
const tree = useTemplateRef<HTMLElement>("tree");
const collapsed = ref(new Set<string>());
const groups = computed(() => groupNodesByParent(props.nodes));
const rows = computed(() => orderedNodes(props.nodes));
const visibleRows = computed(() =>
  visibleOptionRows(groups.value, collapsed.value).map(withInheritedPrice),
);
const { dragged, target, previewTop, start, toggleMenu, moveKey } =
  useOptionTreeDrag(tree, visibleRows, groups, move);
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

function rowClasses(row: OptionTreeRow) {
  return {
    folder: row.node.kind === "section",
    dragging:
      dragged.value === row.node ||
      (dragged.value && row.path.includes(dragged.value)),
    receiving: target.value?.parentId === row.node.key,
  };
}

function withInheritedPrice(row: OptionTreeRow) {
  const source = [...row.path].reverse().find((p) => p.price !== "");

  return {
    ...row,
    inheritedPrice: source?.price ?? "0",
    priceHint:
      source && row.node.price === ""
        ? "Из группы «" + source.name + "» · " + source.price + " ₽"
        : undefined,
  };
}

function toggleGroup(key: string) {
  moveKey.value = "";
  if (collapsed.value.has(key)) {
    collapsed.value.delete(key);
  } else {
    collapsed.value.add(key);
  }
}

function focusGrip(key: string) {
  const grip = tree.value?.querySelector<HTMLButtonElement>(
    "#option-item-" + CSS.escape(key) + " > .entry .drag",
  );

  grip?.focus({ preventScroll: true });
  grip?.scrollIntoView({ block: "nearest" });
}

function closeMoveMenu(event: KeyboardEvent) {
  if (moveKey.value && !event.defaultPrevented) {
    event.stopPropagation();
    event.preventDefault();
    focusGrip(moveKey.value);
    moveKey.value = "";
  }
}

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

  moveKey.value = "";
  if (parentId) {
    collapsed.value.delete(parentId);
  }

  change([
    ...props.nodes,
    { key, kind, name: "", price: "", parentId, isDefault: false },
  ]);
  await nextTick();
  newKey.value = key;
  globalThis.document.getElementById("node-" + key)?.focus();
}

function remove(n: OptionNode) {
  collapsed.value.delete(n.key);
  moveKey.value = "";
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
    const before = offset > 0 ? sibling(other, 1) : other;

    move(n, { parentId: n.parentId, beforeId: before?.key ?? null });
  }
}

function moveOut(n: OptionNode) {
  const parent = props.nodes.find((item) => item.key === n.parentId);

  if (parent) {
    move(n, {
      parentId: parent.parentId,
      beforeId: sibling(parent, 1)?.key ?? null,
    });
  }
}

function move(n: OptionNode, { parentId, beforeId }: OptionPlacement) {
  if (
    props.disabled ||
    n.key === beforeId ||
    (parentId && !foldersFor(n).some((f) => f.key === parentId))
  ) {
    return;
  }

  const next = rows.value.filter((item) => item.key !== n.key);
  const index = beforeId
    ? next.findIndex(
        (item) => item.key === beforeId && item.parentId === parentId,
      )
    : next.length;

  if (index < 0) {
    return;
  }

  const moved = { ...n, parentId };

  next.splice(index, 0, moved);
  for (const ancestor of parents(next, moved)) {
    collapsed.value.delete(ancestor.key);
  }

  change(orderedNodes(next));
  moveKey.value = "";
  void nextTick(() => focusGrip(n.key));
}
</script>
<style scoped>
.tree {
  --amount: 102px;
  --name-padding: 7px;
  --indent: 30px;
  --inset: 0px;
  position: relative;
  font-size: 14px;
  min-width: 0;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.toolbar h3 {
  font-size: 16px;
  font-weight: 600;
  line-height: 22px;
}
.frame {
  margin-inline: calc(-1 * var(--inset));
  border: 1px solid var(--color-border);
  border-radius: 14px;
  overflow: hidden;
}
table {
  width: 100%;
  table-layout: fixed;
  border-spacing: 0;
}
th,
td {
  padding: 0;
  vertical-align: middle;
}
th {
  height: 40px;
  font-weight: 500;
  font-size: 13px;
  color: var(--color-foreground-muted);
  background: var(--color-background);
  white-space: nowrap;
}
.name-heading {
  text-align: left;
  padding-left: calc(var(--control-size) + var(--name-padding) + 1px);
}
.amount {
  width: var(--amount);
  text-align: right;
}
th.amount span {
  float: right;
  padding-right: 9px;
}
.empty {
  padding: 20px;
  text-align: center;
  color: var(--color-foreground-muted);
}
.action {
  width: var(--control-size);
}
.entry > td,
.empty {
  padding-block: 4px;
  border-top: 1px solid var(--catalog-line);
}
.label {
  position: relative;
}
.folder .entry {
  background: color-mix(in srgb, var(--color-primary) 3%, var(--color-surface));
}
.grip-space {
  flex: 0 0 var(--control-size);
}
.price {
  width: 100%;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.entry .price {
  padding-inline: 8px;
  border-color: transparent;
  background: transparent;
}
.folder .price {
  font-weight: 600;
}
.price:focus,
.price:enabled:hover {
  background: var(--color-surface);
}
.entry .drag {
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  color: var(--color-foreground-muted);
}
.entry .drag svg {
  stroke-width: 3.1;
}
.entry .drag:active {
  cursor: grabbing;
}
.entry .drag[aria-expanded="true"],
.entry .drag:enabled:hover {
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
  white-space: nowrap;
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
  margin-top: 18px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 230px);
  align-items: center;
}

.error {
  font-size: 13px;
  line-height: 18px;
  color: var(--color-danger);
  margin-top: 10px;
}
.dragging .entry > td > :not(.insertion) {
  opacity: 0.36;
}
.receiving .entry {
  background: var(--catalog-hover);
}
.insertion {
  position: absolute;
  z-index: 1;
  left: calc(12px + var(--depth) * var(--indent));
  right: calc(8px - var(--amount) - var(--control-size));
  height: 3px;
  background: var(--color-primary);
  border-radius: 2px;
  pointer-events: none;
}
.insertion::before {
  content: "";
  position: absolute;
  left: -4px;
  top: -3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: inherit;
}
.insertion.before {
  top: -1px;
}
.insertion.after {
  bottom: 0;
}
.preview {
  position: absolute;
  z-index: 2;
  pointer-events: none;
  left: 12px;
  max-width: calc(100% - 24px);
  background: var(--color-surface);
  color: var(--color-foreground);
  padding: 8px 14px;
  border-radius: var(--radius-control);
  border: 1px solid var(--catalog-stroke);
  box-shadow: 0 4px 16px #11132924;
  line-height: 20px;
}
.preview strong {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 600;
}
.preview span {
  color: var(--color-primary);
  font-size: 13px;
  line-height: 18px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
@media (max-width: 550px) {
  .tree {
    --inset: 8px;
    --amount: 64px;
    --name-padding: 4px;
    --indent: 21px;
  }
  .toolbar h3 {
    font-size: 15px;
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
  .move .outdent,
  .move-select {
    flex-basis: 100%;
  }
}
@media (max-width: 355px) {
  .tree {
    --amount: 52px;
    --indent: 17px;
    --inset: 11px;
    --name-padding: 2px;
  }
  .entry .price {
    padding-inline: 3px;
  }
  th.amount span {
    padding-right: 4px;
  }
}
</style>
