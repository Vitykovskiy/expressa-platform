<template>
  <div class="node-name" :class="{ group: node.kind === 'section' }">
    <!-- Та же ширина и типографика задают высоту без измерений в момент ввода. -->
    <span class="catalog-input" aria-hidden="true">{{
      node.name || label
    }}</span>
    <textarea
      :id="'node-' + node.key"
      class="catalog-input"
      rows="1"
      required
      enterkeyhint="next"
      :aria-label="label"
      :placeholder="label"
      :value="node.name"
      :disabled="disabled"
      @input="update"
      @blur="emit('blur')"
      @keydown.enter="focusPrice"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { OptionNode } from "../option-tree.types";

const props = defineProps<{ node: OptionNode; disabled: boolean }>();
const emit = defineEmits<{ change: [name: string]; blur: [] }>();

const label = computed(() =>
  props.node.kind === "section" ? "Название группы" : "Название опции",
);

function update(event: Event) {
  const field = event.target;

  if (field instanceof HTMLTextAreaElement) {
    const name = field.value.replace(/[\r\n]+/g, " ");

    if (field.value !== name) {
      field.value = name;
    }

    emit("change", name);
  }
}

function focusPrice(event: KeyboardEvent) {
  if (!event.isComposing) {
    event.preventDefault();
    globalThis.document.getElementById("price-" + props.node.key)?.focus();
  }
}
</script>

<style scoped>
.node-name {
  position: relative;
}
.node-name .catalog-input {
  width: 100%;
  font-family: inherit;
  padding: 11px var(--name-padding);
  background: transparent;
  border-color: transparent;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.node-name span {
  display: block;
  visibility: hidden;
}
.node-name textarea {
  position: absolute;
  inset: 0;
  resize: none;
  overflow: hidden;
  height: 100%;
}
.group .catalog-input {
  font-weight: 600;
}
.node-name textarea:enabled:hover,
.node-name textarea:focus {
  background: var(--color-surface);
}
@media (max-width: 355px) {
  .node-name:not(:focus-within) .catalog-input {
    font-size: 14px;
  }
}
</style>
