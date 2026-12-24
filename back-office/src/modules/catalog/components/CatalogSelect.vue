<template>
  <div class="catalog-select">
    <label v-if="!props.hideLabel" :for="id">{{ props.label }}</label>
    <VOverlay
      v-model="open"
      :disabled="props.disabled"
      :close-on-back="false"
      :scrim="false"
      :transition="false"
      :offset="6"
      :max-height="height"
      :width="props.navigation ? 268 : 0"
      :location="props.navigation ? 'bottom end' : placement"
      location-strategy="connected"
      scroll-strategy="close"
      @after-enter="revealActive"
    >
      <template #activator="{ props: activator }">
        <button
          :id="id"
          v-bind="activator"
          type="button"
          class="catalog-input trigger"
          role="combobox"
          aria-haspopup="listbox"
          :aria-label="props.label"
          :aria-required="props.required"
          :aria-expanded="open"
          :aria-controls="open ? listId : undefined"
          :aria-activedescendant="activeId"
          :disabled="props.disabled"
          @keydown="onKeydown"
        >
          <span :class="{ placeholder: !selected }">{{
            selected?.label ?? props.placeholder
          }}</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5.5 8 4.5 4.5L14.5 8" />
          </svg>
        </button>
      </template>
      <div
        :id="listId"
        ref="list"
        class="catalog-options"
        :class="{ grouped: props.navigation }"
        role="listbox"
        :aria-label="props.label"
        @mousedown.prevent
      >
        <div
          v-for="(option, index) in props.options"
          :id="listId + '-' + index"
          :key="option.value"
          class="item"
          role="option"
          :class="{ highlighted: index === active }"
          :aria-selected="option.value === props.modelValue"
          :aria-disabled="option.disabled"
          @click="choose(option)"
        >
          <span>{{ option.label }}</span>
          <svg
            v-if="option.value === props.modelValue"
            viewBox="0 0 20 20"
            aria-hidden="true"
          >
            <path d="m4 10 4 4 8-8" />
          </svg>
        </div>
      </div>
    </VOverlay>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from "vue";
import { VOverlay } from "vuetify/components/VOverlay";
import type {
  CatalogSelectProps,
  CatalogSelectEmits,
  CatalogSelectOption,
} from "./CatalogSelect.types";

const props = defineProps<CatalogSelectProps>();
const emit = defineEmits<CatalogSelectEmits>();
const id = useId();
const listId = id + "-list";
const list = useTemplateRef<HTMLElement>("list");
const open = ref(false);
const active = ref(-1);
const placement = ref<"top start" | "bottom start">("bottom start");
const height = ref(256);
const selected = computed(() =>
  props.options.find((o) => o.value === props.modelValue),
);
const enabled = computed(() => props.options.filter((o) => !o.disabled));
const activeId = computed(() =>
  open.value && active.value >= 0 ? listId + "-" + active.value : undefined,
);
let prefix = "";
let lastTyped = 0;

function highlight(option?: CatalogSelectOption) {
  active.value = option ? props.options.indexOf(option) : -1;
}

// Учитываем неподвижные кнопки формы. Стандартное позиционирование
// оверлея ограничивает список только краями окна браузера.
function placeList() {
  const trigger = globalThis.document.getElementById(id);
  const body = trigger?.closest(".operations-modal__body");

  if (!body || !trigger) {
    return;
  }

  const bounds = body.getBoundingClientRect();
  const rect = trigger.getBoundingClientRect();
  const above = rect.top - Math.max(0, bounds.top);
  const below = Math.min(globalThis.innerHeight, bounds.bottom) - rect.bottom;
  const preferred = Math.min(256, props.options.length * 44 + 12);
  const useTop = below < preferred + 12 && above > below;

  placement.value = useTop ? "top start" : "bottom start";
  height.value = Math.min(256, Math.max(68, (useTop ? above : below) - 12));
}

watch(
  open,
  (show) => {
    prefix = "";
    if (show) {
      placeList();
      const current = selected.value;

      highlight(current && !current.disabled ? current : enabled.value[0]);
    }
  },
  { flush: "sync" },
);

function revealActive() {
  const panel = list.value;
  const row = panel?.children[active.value];

  if (panel && row instanceof HTMLElement) {
    if (props.navigation && props.options[active.value] === enabled.value[0]) {
      panel.scrollTop = 0;
    } else if (row.offsetTop < panel.scrollTop) {
      panel.scrollTop = row.offsetTop;
    } else if (
      row.offsetTop + row.offsetHeight >
      panel.scrollTop + panel.clientHeight
    ) {
      panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight;
    }
  }
}

watch(activeId, revealActive, { flush: "post" });

function choose(option?: CatalogSelectOption) {
  if (!option || option.disabled || props.disabled) {
    return;
  }

  open.value = false;
  if (option.value !== props.modelValue) {
    emit("update:modelValue", option.value);
  }
}

function onKeydown(event: KeyboardEvent) {
  const key = event.key;

  if (key === "Tab") {
    open.value = false;

    return;
  }

  if (event.ctrlKey || event.metaKey || event.isComposing) {
    return;
  }

  const current = props.options[active.value];
  const index = current ? enabled.value.indexOf(current) : -1;

  switch (key) {
    case "Escape":
      if (!open.value) {
        return;
      }

      open.value = false;
      break;
    case "Enter":
    case " ":
      if (open.value) {
        choose(current);
      } else {
        open.value = true;
      }

      break;
    case "ArrowUp":
    case "ArrowDown":
      if (open.value) {
        const next = index + (key === "ArrowUp" ? -1 : 1);

        highlight(enabled.value[next] ?? current);
      } else {
        open.value = true;
      }

      break;
    case "Home":
    case "End":
      open.value = true;
      highlight(key === "Home" ? enabled.value[0] : enabled.value.at(-1));
      break;
    default:
      if (key.length !== 1 || event.altKey) {
        return;
      }

      open.value = true;
      if (event.timeStamp - lastTyped > 700) {
        prefix = "";
      }

      prefix += key.toLocaleLowerCase();
      lastTyped = event.timeStamp;
      highlight(
        enabled.value.find((o) =>
          o.label.toLocaleLowerCase().startsWith(prefix),
        ) ?? current,
      );
  }

  event.preventDefault();
  event.stopPropagation();
}
</script>

<style scoped>
.catalog-select {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  align-content: start;
  color: var(--color-foreground);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  font-weight: 400;
  cursor: pointer;
}
.catalog-select
  .trigger:enabled:not(:focus-visible):not([aria-expanded="true"]) {
  box-shadow: none;
}
.trigger span {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.placeholder {
  color: var(--color-foreground-muted);
}
svg {
  width: 18px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.trigger svg {
  color: var(--color-foreground-muted);
}
.trigger[aria-expanded="true"] svg {
  color: var(--color-primary);
  transform: rotate(180deg);
}
.catalog-options {
  position: relative;
  max-height: inherit;
  border-radius: 14px;
  border: 1px solid var(--color-border);
  padding: 5px;
  background: var(--color-surface);
  box-shadow:
    0 10px 30px #1317391c,
    0 2px 7px #1317390a;
  overflow-y: auto;
  overscroll-behavior: contain;
  color: var(--color-foreground);
  font:
    400 14px/20px Inter,
    sans-serif;
}
.item {
  padding: 10px;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 9px;
  cursor: pointer;
}
.item span {
  flex: 1;
  overflow-wrap: anywhere;
}
.item[aria-selected="true"] {
  color: var(--color-primary);
  font-weight: 600;
}
.item.highlighted {
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-surface));
}
.item[aria-disabled="true"] {
  cursor: default;
  opacity: var(--opacity-disabled);
}
.grouped .item[aria-disabled="true"] {
  min-height: 28px;
  padding-block: 4px;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-foreground-muted);
  opacity: 1;
}
.grouped .item + .item[aria-disabled="true"] {
  margin-top: 4px;
  padding-top: 8px;
  border-radius: 0;
  border-top: 1px solid var(--color-border);
}
@media (hover: hover) {
  .item:not([aria-disabled="true"]):hover {
    background: var(--color-background);
  }
}
</style>
