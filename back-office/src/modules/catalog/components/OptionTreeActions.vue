<template>
  <div class="actions" :class="{ inside: props.parent }">
    <button
      class="catalog-add"
      type="button"
      :disabled="props.disabled"
      :aria-label="'Добавить опцию' + destination"
      @click="add('option')"
    >
      <span v-if="!props.parent" class="long">Добавить опцию</span
      ><span class="short">Опция</span>
    </button>
    <button
      class="catalog-add folder-add"
      type="button"
      :disabled="props.disabled"
      :aria-label="folderLabel"
      @click="add('section')"
    >
      <svg viewBox="0 0 22 22" aria-hidden="true">
        <path
          d="M2 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"
        />
        <path d="M11 10v5m-2.5-2.5h5" />
      </svg>
      {{ props.parent ? "Подгруппа" : "Группа" }}
    </button>
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { OptionNode } from "../option-tree.types";
import type {
  OptionTreeActionsProps,
  OptionTreeLevelEmits,
} from "./OptionTreeLevel.types";

const props = defineProps<OptionTreeActionsProps>();
const emit = defineEmits<OptionTreeLevelEmits>();
const destination = computed(() =>
  props.parent ? " в " + (props.parent.name || "группу") : "",
);
const folderLabel = computed(() =>
  props.parent ? "Добавить подгруппу" + destination.value : "Добавить группу",
);

function add(kind: OptionNode["kind"]) {
  emit("add", kind, props.parent?.key ?? null);
}
</script>
<style scoped>
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.actions .folder-add::before {
  content: none;
}
.folder-add svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.actions.inside {
  margin: 0 var(--control-size);
}
.actions.inside .catalog-add {
  min-height: var(--compact-size);
  padding: 6px 12px;
  background: var(--color-surface);
  font-size: 13px;
}
.actions .long + .short {
  display: none;
}
@media (max-width: 550px) {
  .actions .long {
    display: none;
  }
  .actions .long + .short {
    display: inline;
  }
  .actions {
    gap: 6px;
  }
  .actions.inside {
    margin-inline: 10px;
    gap: 6px;
  }
  .actions .catalog-add {
    padding-inline: 9px;
    flex: auto;
    font-size: 13px;
    gap: 5px;
  }
}
</style>
