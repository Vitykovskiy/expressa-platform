<template>
  <div v-if="!parent" class="actions">
    <button
      class="catalog-add"
      type="button"
      :disabled="disabled"
      aria-label="Добавить опцию"
      @click="add('option')"
    >
      Опция
    </button>
    <button
      class="catalog-add folder-add"
      type="button"
      :disabled="disabled"
      aria-label="Добавить группу"
      @click="add('section')"
    >
      <svg viewBox="0 0 22 22" aria-hidden="true">
        <path
          d="M2 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"
        />
        <path d="M11 10v5m-2.5-2.5h5" />
      </svg>
      Группа
    </button>
  </div>
  <VMenu
    v-else
    location="bottom end"
    :offset="4"
    :transition="false"
    :disabled="disabled"
    scroll-strategy="close"
  >
    <template #activator="{ props: activator }">
      <button
        v-bind="activator"
        type="button"
        class="catalog-icon-button more"
        :disabled="disabled"
        :aria-label="label"
        :title="label"
      >
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <path d="M5 11h.1M11 11h.1M17 11h.1" />
        </svg>
      </button>
    </template>
    <div class="group-menu" role="menu" :aria-label="label">
      <button type="button" role="menuitem" @click="add('option')">
        Добавить опцию
      </button>
      <button type="button" role="menuitem" @click="add('section')">
        Добавить подгруппу
      </button>
      <button
        type="button"
        role="menuitem"
        class="ungroup"
        @click="emit('ungroup', parent)"
      >
        Разгруппировать
      </button>
    </div>
  </VMenu>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { VMenu } from "vuetify/components/VMenu";
import type { OptionNode } from "../option-tree.types";
import type {
  OptionTreeActionsProps,
  OptionTreeActionsEmits,
} from "./OptionTreeLevel.types";

defineOptions({ inheritAttrs: false });
const props = defineProps<OptionTreeActionsProps>();
const emit = defineEmits<OptionTreeActionsEmits>();
const label = computed(
  () => "Действия группы «" + (props.parent?.name || "Новая группа") + "»",
);

function add(kind: OptionNode["kind"]) {
  emit("add", kind, props.parent?.key ?? null);
}
</script>

<style scoped>
.actions {
  display: flex;
  gap: 8px;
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
  stroke-linecap: round;
  stroke-linejoin: round;
}
.actions .catalog-add {
  min-height: var(--compact-size);
  padding: 6px 12px;
}
.catalog-icon-button.more svg {
  stroke-width: 3.6;
}
.more[aria-expanded="true"],
.more:enabled:hover {
  color: var(--color-primary);
  background: var(--catalog-hover);
}
/* Меню открывается над модальным окном. Размер и тень как у выпадающего списка. */
.group-menu {
  display: grid;
  padding: 6px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  box-shadow: 0 8px 32px #1113291a;
}
.group-menu button {
  text-align: left;
  font-size: 14px;
  font-weight: 500;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: var(--radius-control);
  color: var(--color-foreground);
  cursor: pointer;
}
.group-menu .ungroup {
  color: var(--color-danger);
}
.group-menu button:hover,
.group-menu button:focus-visible {
  background: var(--color-background);
}
@media (max-width: 550px) {
  .actions .catalog-add {
    padding-inline: 10px;
    font-size: 13px;
    gap: 5px;
  }
}
</style>
