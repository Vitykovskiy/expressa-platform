<template>
  <fieldset
    v-if="groups.length"
    ref="list"
    class="rules"
    :disabled="disabled"
    aria-label="Опции товара"
    @keydown.esc="onEscape"
  >
    <div class="heading">
      <strong>Опции товара</strong>
      <button v-if="rules.length" class="reset" type="button" @click="resetAll">
        Вернуть всё из категории
      </button>
    </div>
    <span class="announcement" role="status">{{ announcement }}</span>
    <div
      v-for="(g, index) in groups"
      :key="g.id"
      class="group"
      :class="{
        active: enabled(g.id),
        dragging: drag?.from === index,
      }"
      :style="rowStyle(index)"
    >
      <div class="line">
        <button
          v-if="index < active.length && active.length > 1"
          class="grip"
          type="button"
          :aria-label="'Переместить «' + g.name + '»'"
          :aria-expanded="menu === g.id"
          :disabled="disabled"
          aria-keyshortcuts="ArrowUp ArrowDown"
          title="Перетащить или выбрать положение"
          @pointerdown="start($event, index)"
          @click="toggleMenu($event, g.id)"
          @keydown.up.prevent="move(index, index - 1)"
          @keydown.down.prevent="move(index, index + 1)"
        >
          <svg viewBox="0 0 22 22" aria-hidden="true">
            <path d="M8 5h.1M14 5h.1M8 11h.1M14 11h.1M8 17h.1M14 17h.1" />
          </svg>
        </button>
        <CatalogChoice
          :label="g.name"
          :hint="options(g.id).length ? origin(g.id) : 'Нет вариантов'"
          :model-value="enabled(g.id)"
          @update:model-value="toggle(g.id)"
        />
        <button
          v-if="enabled(g.id) && options(g.id).length"
          class="configure"
          type="button"
          :aria-expanded="expanded === g.id"
          :aria-label="
            (expanded === g.id ? 'Свернуть ' : 'Настроить ') + g.name
          "
          @click="configure(g.id)"
        >
          <span>{{ expanded === g.id ? "Свернуть" : "Настроить" }}</span>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m4 6 4 4 4-4" />
          </svg>
        </button>
      </div>
      <div v-if="menu === g.id" class="moves">
        <button
          type="button"
          :disabled="index === 0"
          @click="move(index, index - 1)"
        >
          ↑ Выше
        </button>
        <button
          type="button"
          :disabled="index === active.length - 1"
          @click="move(index, index + 1)"
        >
          ↓ Ниже
        </button>
      </div>
      <div
        v-if="expanded === g.id && enabled(g.id) && options(g.id).length"
        class="settings"
      >
        <div class="catalog-switches">
          <CatalogChoice
            kind="switch"
            label="Обязательный выбор"
            :model-value="required(g)"
            @update:model-value="
              update(g.id, {
                required: $event === g.minSelect > 0 ? null : $event,
              })
            "
          />
          <CatalogChoice
            kind="switch"
            label="Единственный выбор"
            :model-value="single(g)"
            @update:model-value="
              update(g.id, {
                singleSelection:
                  $event === (g.selectionType === 'single') ? null : $event,
              })
            "
          />
        </div>
        <div class="prices"><span>Варианты</span><span>Доплата, ₽</span></div>
        <template v-for="row in variants" :key="row.key">
          <div
            v-if="row.option"
            class="line variant"
            :style="{ '--depth': row.depth }"
          >
            <CatalogChoice
              :label="row.name"
              :model-value="!row.override?.hidden"
              @update:model-value="edit(row.option, { hidden: !$event })"
            />
            <input
              type="text"
              class="catalog-input price"
              inputmode="numeric"
              pattern="[0-9]*"
              :aria-label="'Доплата за ' + row.name"
              :placeholder="String(row.option.priceDelta)"
              :disabled="row.override?.hidden"
              :value="row.override?.priceDelta ?? ''"
              @input="editPrice(row.option, $event)"
            />
          </div>
          <div v-else class="section" :style="{ '--depth': row.depth }">
            <svg aria-hidden="true" viewBox="0 0 22 20">
              <path d="M2 5q0-2 2-2h5l2 3h7q2 0 2 2v8q0 1-2 1H4q-2 0-2-2Z" />
            </svg>
            {{ row.name }}
          </div>
        </template>
        <button
          v-if="changed(g.id)"
          class="reset"
          type="button"
          @click="reset(g.id)"
        >
          <svg aria-hidden="true" viewBox="0 0 18 18">
            <path d="M2.5 8a6.5 6.5 0 1 1 1.9 5.8M2.5 3.5V8h4.6" />
          </svg>
          Сбросить настройки «{{ g.name }}»
        </button>
      </div>
      <p v-if="enabled(g.id) && invalid(g)" role="status">
        {{
          options(g.id).length
            ? "Оставьте хотя бы один вариант или выключите обязательный выбор."
            : "Отключите категорию или добавьте в неё варианты."
        }}
      </p>
    </div>
  </fieldset>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { useCatalogRowMove } from "./useCatalogRowMove";
import {
  defaultProductGroups,
  orderedProductGroups,
  moveProductGroup,
  hasProductOverride,
  keepProductRule,
} from "../product-option-order";
import CatalogChoice from "./CatalogChoice.vue";
import type {
  CatalogData,
  CatalogModifierGroup,
  CatalogOption,
} from "../catalog.types";
import type { ProductRule } from "../option-tree.types";
import { parseCatalogMoney } from "../catalog-pricing";
import { editNodes, orderedNodes, parents } from "../option-tree";

const props = defineProps<{
  catalog: CatalogData;
  categoryId: string;
  rules: readonly ProductRule[];
  disabled: boolean;
}>();
const emit = defineEmits<{ change: [rules: readonly ProductRule[]] }>();
const expanded = ref("");
const list = useTemplateRef<HTMLFieldSetElement>("list");
const announcement = ref("");
const { menu, drag, start, cancel, toggleMenu, rowStyle } = useCatalogRowMove(
  move,
  {
    list: "fieldset",
    rows: ".group.active",
    viewport: ".operations-modal__body",
  },
);
const inherited = computed(() =>
  props.catalog.categoryModifierGroups
    .filter((link) => link.categoryId === props.categoryId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((link) => link.groupId),
);
const defaults = computed(() =>
  defaultProductGroups(inherited.value, props.rules),
);
const active = computed(() =>
  orderedProductGroups(defaults.value, props.rules),
);
const groups = computed(() => {
  const all = props.catalog.modifierGroups;
  const positions = new Map(active.value.map((id, index) => [id, index]));

  return [...all].sort(
    (a, b) =>
      (positions.get(a.id) ?? all.length) - (positions.get(b.id) ?? all.length),
  );
});

function move(from: number, to: number) {
  const group = groups.value[from];

  if (
    props.disabled ||
    !group ||
    to < 0 ||
    to >= active.value.length ||
    from === to
  ) {
    return;
  }

  cancel();
  emit("change", moveProductGroup(props.rules, defaults.value, from, to));
  announcement.value =
    group.name + ", позиция " + (to + 1) + " из " + active.value.length;
  void nextTick(() => {
    const handle = list.value?.querySelectorAll<HTMLButtonElement>(".grip")[to];

    handle?.focus({ preventScroll: true });
    handle?.scrollIntoView({ block: "nearest" });
  });
}

function onEscape(event: KeyboardEvent) {
  if (drag.value || menu.value) {
    event.stopPropagation();
    event.preventDefault();
    cancel();
  }
}

function configure(id: string) {
  cancel();
  expanded.value = expanded.value === id ? "" : id;
}

const variants = computed(() => {
  const group = props.catalog.modifierGroups.find(
    (g) => g.id === expanded.value,
  );

  if (!group) {
    return [];
  }

  const nodes = editNodes(props.catalog, group);
  const byId = new Map(options(group.id).map((o) => [o.id, o]));

  return orderedNodes(nodes).map((node) => {
    const item = byId.get(node.key);

    return {
      key: node.key,
      name: node.name,
      depth: Math.min(3, parents(nodes, node).length),
      option: item,
      override: item ? option(item) : undefined,
    };
  });
});

function rule(id: string) {
  return props.rules.find((r) => r.groupId === id);
}

function required(g: CatalogModifierGroup) {
  return rule(g.id)?.required ?? g.minSelect > 0;
}

function single(g: CatalogModifierGroup) {
  return rule(g.id)?.singleSelection ?? g.selectionType === "single";
}

function enabled(id: string) {
  return active.value.includes(id);
}

function options(id: string) {
  return props.catalog.modifierOptions.filter((o) => o.groupId === id);
}

function option(o: CatalogOption) {
  return rule(o.groupId)?.options.find((x) => x.id === o.id);
}

function invalid(g: CatalogModifierGroup) {
  return required(g) && !options(g.id).some((o) => !option(o)?.hidden);
}

function changed(id: string) {
  const r = rule(id);

  return r && hasProductOverride(r);
}

function origin(id: string) {
  if (!enabled(id)) {
    return inherited.value.includes(id) ? "Исключено" : "";
  }

  if (changed(id)) {
    return "Изменено";
  }

  return inherited.value.includes(id) ? "Из категории" : "Добавлено";
}

function resetAll() {
  cancel();
  expanded.value = "";
  emit("change", []);
}

function update(id: string, patch: Partial<ProductRule>) {
  const next: ProductRule = {
    mode: inherited.value.includes(id) ? "inherit" : "include",
    groupId: id,
    sortOrder: undefined,
    required: null,
    singleSelection: null,
    options: [],
    ...rule(id),
    ...patch,
  };
  const rules = new Map(props.rules.map((r) => [r.groupId, r]));

  rules.set(id, next);
  emit("change", [...rules.values()].filter(keepProductRule));
}

function toggle(id: string) {
  cancel();
  expanded.value = "";
  if (inherited.value.includes(id)) {
    update(id, {
      mode: enabled(id) ? "exclude" : "inherit",
      sortOrder: undefined,
    });
  } else if (enabled(id)) {
    emit(
      "change",
      props.rules.filter((r) => r.groupId !== id),
    );
  } else {
    update(id, { mode: "include" });
  }
}

function reset(id: string) {
  update(id, { required: null, singleSelection: null, options: [] });
}

function edit(
  o: CatalogOption,
  patch: Partial<ProductRule["options"][number]>,
) {
  const options = rule(o.groupId)?.options.filter((x) => x.id !== o.id) ?? [];
  const next = {
    id: o.id,
    hidden: false,
    priceDelta: null,
    ...option(o),
    ...patch,
  };

  if (next.hidden || next.priceDelta !== null) {
    options.push(next);
  }

  update(o.groupId, { options });
}

function editPrice(o: CatalogOption, event: Event) {
  const input = event.target;

  if (!(input instanceof HTMLInputElement)) {
    return;
  }

  const price = parseCatalogMoney(input.value);

  if (input.value !== "" && price === null) {
    input.value = option(o)?.priceDelta?.toString() ?? "";

    return;
  }

  edit(o, { priceDelta: price });
}
</script>
<style scoped>
.rules {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
  border: none;
  color: var(--color-foreground);
  font-size: 14px;
}
.heading,
.line,
.prices {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}
.heading {
  min-height: 26px;
  flex-wrap: wrap;
}
.heading strong {
  font-size: 16px;
  font-weight: 600;
}
.group {
  position: relative;
  padding: 10px 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
}
.group.active {
  background: var(--catalog-tint);
  border-color: color-mix(
    in srgb,
    var(--color-primary) 25%,
    var(--color-surface)
  );
}
.line label {
  flex: 1;
}
button {
  font-size: 13px;
  font-weight: 500;
  min-height: var(--compact-size);
  color: var(--color-primary);
  border-radius: var(--radius-control);
  line-height: 18px;
  cursor: pointer;
}
.configure {
  display: flex;
  flex: none;
  gap: 4px;
  padding: 0 10px;
  align-items: center;
  background: var(--color-surface);
  border: 1px solid var(--catalog-stroke);
}
.configure svg {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
  fill: none;
}
.configure[aria-expanded="true"] svg {
  transform: rotate(180deg);
}
.configure:hover {
  background: var(--catalog-hover);
}
.announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
}
.grip {
  display: grid;
  place-items: center;
  flex: 0 0 var(--compact-size);
  margin-inline: -10px -6px;
  min-height: var(--control-size);
  color: var(--color-foreground-muted);
  touch-action: none;
  cursor: grab;
  user-select: none;
  -webkit-touch-callout: none;
}
.grip svg {
  width: 22px;
  stroke: currentColor;
  stroke-width: 3.2;
  stroke-linecap: round;
  pointer-events: none;
}
.grip:hover,
.grip[aria-expanded="true"] {
  color: var(--color-primary);
  background: var(--catalog-hover);
}
.group.dragging {
  z-index: 1;
  border-color: var(--color-primary);
  box-shadow: 0 6px 18px #11132924;
}
.dragging .grip {
  color: var(--color-primary);
  cursor: grabbing;
}
.moves {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.moves button {
  flex: 1;
  background: var(--color-surface);
  border: 1px solid var(--catalog-stroke);
}
.moves button:disabled {
  opacity: 0.45;
  cursor: default;
}
.reset {
  overflow-wrap: anywhere;
  text-align: left;
}
.reset:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.settings {
  margin: 10px -14px -10px;
  padding: 0 14px 12px;
  background: var(--color-surface);
  border-top: 1px solid var(--catalog-hover);
  border-radius: 0 0 14px 14px;
}
.settings .catalog-switches {
  background: transparent;
  padding: 0;
}
.settings .catalog-switches label {
  border-color: var(--catalog-line);
}
.prices {
  padding-block: 12px 4px;
  border-top: 1px solid var(--catalog-line);
  font-size: 13px;
  color: var(--color-foreground-muted);
}
.settings .line {
  margin-top: 6px;
}
.variant,
.section {
  padding-left: calc(var(--depth) * 16px);
}
.section {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 12px;
  padding-block: 4px;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.section svg {
  flex: none;
  width: 17px;
  height: 16px;
  fill: var(--catalog-tint);
  stroke: var(--color-primary);
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.settings .price {
  flex: none;
  width: 92px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.settings .reset {
  margin-top: 8px;
  display: flex;
  gap: 6px;
  align-items: center;
  font-weight: 500;
}
.reset svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: none;
}
.group p {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--color-danger);
}
@media (max-width: 480px) {
  .heading {
    gap: 0 6px;
  }
  .heading strong {
    font-size: 15px;
  }
  .configure {
    padding-inline: 8px;
  }
  .configure span {
    display: none;
  }
  .settings .price {
    width: 74px;
  }
  .variant,
  .section {
    padding-left: calc(var(--depth) * 8px);
  }
}
</style>
