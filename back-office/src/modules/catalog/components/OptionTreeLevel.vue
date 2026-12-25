<template>
  <div class="level">
    <span
      v-for="guide in row.guides"
      :key="guide.key"
      aria-hidden="true"
      class="guide"
      :class="{ continues: guide.continues }"
    />
    <slot name="grip" />
    <OptionTreeName
      class="name"
      :node="row.node"
      :disabled="disabled"
      @blur="emit('blur')"
      @change="emit('change', $event)"
    />
    <button
      v-if="isGroup"
      type="button"
      class="catalog-icon-button toggle"
      :aria-expanded="!row.collapsed"
      :aria-label="toggleLabel"
      :disabled="disabled"
      @click="emit('toggle')"
    >
      <svg viewBox="0 0 22 22" aria-hidden="true">
        <path d="m6 9 5 5 5-5" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { VNode } from "vue";
import OptionTreeName from "./OptionTreeName.vue";
import type { OptionTreeRow } from "./OptionTreeLevel.types";

const props = defineProps<{ row: OptionTreeRow; disabled: boolean }>();
const emit = defineEmits<{ toggle: []; change: [name: string]; blur: [] }>();

defineSlots<{ grip: () => VNode[] }>();
const isGroup = computed(() => props.row.node.kind === "section");
const toggleLabel = computed(() => {
  const action = props.row.collapsed ? "Раскрыть" : "Свернуть";

  return action + " группу «" + (props.row.node.name || "Новая группа") + "»";
});
</script>

<style scoped>
.level {
  display: flex;
  align-items: center;
  min-width: 0;
}
.guide {
  flex: 0 0 var(--indent);
  align-self: stretch;
  position: relative;
}
.guide::before,
.guide:last-of-type::after {
  content: "";
  position: absolute;
  left: calc(var(--indent) / 2);
}
.guide.continues::before {
  top: -5px;
  bottom: -5px;
  border-left: 1px solid var(--color-border);
}
.guide:last-of-type::after {
  top: -5px;
  height: calc(50% + 5px);
  width: calc(var(--indent) / 2);
  border: solid var(--color-border);
  border-width: 0 0 1px 1px;
  border-bottom-left-radius: 6px;
}
.level .toggle {
  color: var(--color-primary);
}
.toggle[aria-expanded="false"] svg {
  transform: rotate(-90deg);
}
.toggle:enabled:hover {
  background: var(--catalog-hover);
}
.name {
  flex: 1;
  min-width: 0;
}
</style>
