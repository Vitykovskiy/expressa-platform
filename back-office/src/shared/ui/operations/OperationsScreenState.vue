<template>
  <div class="screen-state" :role="props.announce ? 'status' : undefined">
    <svg
      v-if="props.readFailure || props.accessDenied"
      class="screen-state__icon"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="2" />
      <template v-if="props.readFailure">
        <circle cx="11.5" cy="13" r="1.25" fill="currentColor" />
        <circle cx="20.5" cy="13" r="1.25" fill="currentColor" />
        <path
          d="M11 21a6.1 6.1 0 0 1 10 0"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </template>
      <g v-else stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <path d="M12.5 15v-1.5a3.5 3.5 0 0 1 7 0V15" />
        <rect x="10.5" y="15" width="11" height="8" rx="2" />
      </g>
    </svg>
    <img
      v-else
      class="screen-state__icon"
      :src="props.icon ?? DEFAULT_SCREEN_STATE_ICON"
      alt=""
    />
    <component :is="props.heading ?? 'h2'" class="screen-state__title">
      {{ title }}
    </component>
    <p class="screen-state__description">{{ description }}</p>
    <OperationsButton
      v-if="actionLabel"
      class="screen-state__action"
      :label="actionLabel"
      :to="props.actionTo"
      :disabled="props.actionDisabled || props.readFailure === 'offline'"
      @click="emit('action')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import OperationsButton from "./OperationsButton.vue";
import {
  DEFAULT_SCREEN_STATE_ICON,
  READ_FAILURE_DESCRIPTION,
} from "./OperationsScreenState.constants";
import type { OperationsScreenStateProps } from "./OperationsScreenState.types";

const props = defineProps<OperationsScreenStateProps>();
const emit = defineEmits<{ action: [] }>();

const title = computed(() =>
  props.readFailure ? "Что-то пошло не так" : props.title,
);
const description = computed(() => {
  if (props.readFailure === "offline") {
    return READ_FAILURE_DESCRIPTION.offline;
  }

  return (
    props.description ??
    (props.readFailure ? READ_FAILURE_DESCRIPTION.unavailable : undefined)
  );
});
const actionLabel = computed(
  () => props.actionLabel ?? (props.readFailure ? "Повторить" : undefined),
);
</script>

<style scoped>
/* Свободное место вокруг сообщения и короткий интервал между строками
   сохраняют композицию пустого состояния; соответствующих токенов нет. */
.screen-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 64px 24px 48px;
  text-align: center;
}
.screen-state__icon {
  flex-shrink: 0;
  display: block;
  width: 36px;
  height: 36px;
  margin-bottom: 8px;
  color: var(--color-foreground-muted);
}
/* Заголовок и описание имеют собственную иерархию пустого состояния;
   типографических токенов нет, цвета продолжают задаваться темой. */
.screen-state__title {
  margin: 0;
  color: var(--color-foreground);
  font-size: 18px;
  font-weight: 600;
  line-height: 28px;
}
.screen-state__description {
  width: 100%;
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  text-wrap: balance;
}
.screen-state__action {
  margin-top: 12px;
}
@media (max-width: 767px) {
  .screen-state {
    padding-top: 48px;
    padding-inline: 8px;
  }
}
</style>
