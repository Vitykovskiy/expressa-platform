<template>
  <div class="source-toast" :class="`source-toast--${props.type}`">
    <div class="source-toast__status">
      <div class="source-toast__icon-box">
        <span class="source-toast__icon" aria-hidden="true" />
      </div>
      <p class="source-toast__message">{{ props.message }}</p>

      <button
        type="button"
        aria-label="Закрыть"
        class="source-toast__close"
        @click="emit('dismiss')"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
    <div v-if="$slots.action" class="source-toast__actions">
      <slot name="action" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { TOAST_ICONS } from "./SourceToast.constants";
import type { SourceToastEmits, SourceToastProps } from "./SourceToast.types";
import "../operations/operations.tokens.css";

const props = defineProps<SourceToastProps>();
const emit = defineEmits<SourceToastEmits>();
const icon = computed(() => `url("${TOAST_ICONS[props.type]}")`);
</script>

<style scoped>
/* Ширина и интервалы сохраняют исходную компоновку уведомления; в теме для них нет
   токенов. Цвета, рамка, радиус и тень остаются под управлением темы. */
.source-toast {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 356px;
  padding: 16px;
  overflow: clip;
  border: 1px solid
    color-mix(in srgb, var(--toast-accent) 24%, var(--toast-border));
  border-radius: var(--toast-radius);
  background: var(--toast-tint);
  color: var(--toast-foreground);
  box-shadow: var(--toast-shadow);
  font-family: Inter, sans-serif;
}
.source-toast--success {
  --toast-accent: var(--operations-confirmed-foreground);
  --toast-tint: var(--operations-confirmed-surface);
}
.source-toast--info {
  --toast-accent: var(--color-primary);
  --toast-tint: var(--operations-created-surface);
}
.source-toast--warning {
  --toast-accent: var(--operations-ready-foreground);
  --toast-tint: var(--operations-ready-surface);
}
.source-toast--error {
  --toast-accent: var(--color-danger);
  --toast-tint: var(--operations-danger-surface);
}
.source-toast__status {
  display: flex;
  align-items: center;
  gap: 6px;
}
.source-toast__close {
  flex-shrink: 0;
  width: 40px;
  min-height: 40px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  color: var(--color-foreground-muted);
  background: transparent;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}
.source-toast__close:focus-visible {
  outline: 2px solid var(--color-primary);
}
.source-toast__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: 8px;
  padding-inline-start: 23px;
  pointer-events: auto;
}

/* Место в строке уже самого SVG: файлы из TOAST_ICONS имеют размер 20×20.
   Этот блок резервирует место, но не обрезает выступающий рисунок. */
.source-toast__icon-box {
  position: relative;
  flex-shrink: 0;
  width: 17px;
  height: 16px;
}

/* Смещения сохраняют положение исходных SVG относительно текста. */
.source-toast__icon {
  position: absolute;
  top: -2px;
  left: -4px;
  display: block;
  width: 20px;
  height: 20px;
  background: var(--toast-accent);
  mask: v-bind(icon) center / contain no-repeat;
}

/* У уведомления собственная плотность текста без типографического токена в теме.
   Минимальная ширина и перенос позволяют длинному сообщению сжиматься в гибкой строке. */
.source-toast__message {
  flex: 1 0 0;
  min-width: 1px;
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
}

/* Узкий вариант уведомления использует собственный порог ширины и боковые поля;
   он не связан с переходом рабочих диалогов в нижнюю панель. */
@media (max-width: 600px) {
  .source-toast {
    width: calc(100vw - 32px);
  }
}
</style>
