<template>
  <div
    class="ui-read-error"
    :class="{ 'ui-read-error--surface': props.onSurface }"
  >
    <svg
      class="ui-read-error__icon"
      viewBox="0 0 56 56"
      fill="none"
      stroke="currentColor"
      stroke-width="2.35"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path
        d="M6.5 22h35v5.5c0 12.1-5.8 21-13.4 21h-8.2C12.3 48.5 6.5 39.6 6.5 27.5V22Z"
      />
      <path d="M41.5 25.5h2.3a7.8 7.8 0 0 1 0 15.6h-5.1" />
      <path
        d="M17.9 16.4c-3.1-3.3 2.4-5.6.1-8.9m6.8 7.5c-3.6-3.8 3.5-6.5.2-10.3m7.1 11.7c-3.1-3.3 2.3-5.6.1-8.9"
      />
      <path d="M18.5 29v4.1m11.2-4.1v4.1m-9.4 7.1a4.8 4.8 0 0 1 7.6 0" />
    </svg>
    <p role="alert">{{ props.message }}</p>
    <UiBtn
      type="button"
      class="ui-read-error__retry"
      :disabled="props.disabled"
      :loading="props.loading"
      @click="emit('refresh')"
    >
      <RotateCw :size="20" aria-hidden="true" />
      Обновить
    </UiBtn>
  </div>
</template>

<script setup lang="ts">
import { RotateCw } from "lucide-vue-next";
import UiBtn from "../btn/UiBtn.vue";
import type { UiReadErrorProps } from "./UiReadError.types";

const props = defineProps<UiReadErrorProps>();
const emit = defineEmits<{ refresh: [] }>();
</script>

<style scoped>
.ui-read-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: var(--customer-space-5);
  min-height: 12rem; /* Высота блока 192 px в Figma. */
  padding: var(--customer-space-9);
  color: var(--customer-text);
  text-align: center;
}
.ui-read-error--surface {
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
}
.ui-read-error__icon {
  flex: none;
  width: 3.5rem;
  height: 3.5rem;
}
.ui-read-error p {
  margin: 0;
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
}
.ui-read-error__retry {
  gap: var(--customer-space-5);
  padding-inline: var(--customer-space-9);
  font-weight: var(--customer-font-weight-extrabold);
}
.ui-read-error__retry:hover:not(:disabled) {
  background: var(--customer-color-white-15);
}
.ui-read-error--surface .ui-read-error__retry:hover:not(:disabled) {
  background: var(--customer-color-blue-500-10);
}
</style>
