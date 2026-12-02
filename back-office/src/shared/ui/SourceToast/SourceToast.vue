<template>
  <VSnackbar
    class="app-toast"
    style="z-index: var(--staff-notification-layer)"
    :style="viewportStyle"
    :attach="props.dialog ?? false"
    location="top"
    variant="text"
    :model-value="props.visible"
    :timeout="props.timeout"
    @update:model-value="updateVisibility"
  >
    <div
      ref="card"
      class="source-toast"
      :class="`source-toast--${props.notice.type}`"
      :style="{ '--toast-icon': icon }"
    >
      <div class="source-toast__status">
        <div class="source-toast__icon-box">
          <span class="source-toast__icon" aria-hidden="true" />
        </div>
        <p class="source-toast__message">{{ props.notice.message }}</p>

        <button
          type="button"
          aria-label="Закрыть"
          class="source-toast__close"
          @click="dismiss"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div v-if="$slots.action" class="source-toast__actions">
        <slot name="action" :notice-id="props.notice.id" />
      </div>
    </div>
  </VSnackbar>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { VSnackbar } from "vuetify/components/VSnackbar";
import { TOAST_ICONS } from "./SourceToast.constants";
import type {
  SourceToastEmits,
  SourceToastProps,
  SourceToastSlots,
} from "./SourceToast.types";
import "../operations/operations.tokens.css";

const props = defineProps<SourceToastProps>();
const emit = defineEmits<SourceToastEmits>();

defineSlots<SourceToastSlots>();

const card = useTemplateRef<globalThis.HTMLElement>("card");
const viewport = globalThis.visualViewport;
const viewportStyle = shallowRef<Record<string, string>>();
const icon = computed(() => `url("${TOAST_ICONS[props.notice.type]}")`);

function syncViewport() {
  if (viewport) {
    viewportStyle.value = {
      "--notice-viewport-top": `${viewport.offsetTop}px`,
      "--notice-viewport-left": `${viewport.offsetLeft}px`,
      "--notice-viewport-width": `${viewport.width}px`,
    };
  }
}

function restoreDialogFocus() {
  if (card.value?.contains(globalThis.document.activeElement)) {
    props.dialog?.focus({ preventScroll: true });
  }
}

function dismiss() {
  emit("dismiss", props.notice.id);
}

function updateVisibility(visible: boolean) {
  if (!visible) {
    dismiss();
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) {
      restoreDialogFocus();
    }
  },
  { flush: "sync" },
);

onMounted(() => {
  syncViewport();
  viewport?.addEventListener("resize", syncViewport);
  viewport?.addEventListener("scroll", syncViewport);
});

onBeforeUnmount(() => {
  restoreDialogFocus();
  viewport?.removeEventListener("resize", syncViewport);
  viewport?.removeEventListener("scroll", syncViewport);
});
</script>

<style scoped>
/* Содержимое VDialog задаёт границу фокуса. Без layout containment
   фиксированный слой внутри него привязан к экрану, включая нижние панели. */
:global(.staff-dialog-notice-host.v-overlay__content) {
  contain: none;
}
:global(.app-toast.v-snackbar) {
  /* Общий для Expressa уровень уведомлений выше меню и диалогов Vuetify. */
  --staff-notification-layer: 2500;
  --notice-top-gap: 24px;
  position: fixed;
  top: calc(
    var(--notice-viewport-top, 0px) + env(safe-area-inset-top) +
      var(--notice-top-gap)
  );
  right: auto;
  bottom: auto;
  left: var(--notice-viewport-left, 0px);
  width: var(--notice-viewport-width, 100%);
  margin: 0;
  padding: 0 max(16px, env(safe-area-inset-right)) 0
    max(16px, env(safe-area-inset-left));
  pointer-events: none;
}
:global(.app-toast .v-snackbar__wrapper) {
  position: relative;
  width: min(100%, 356px);
  min-width: 0;
  overflow: visible;
  pointer-events: auto;
}
:global(.app-toast .v-snackbar__content) {
  min-width: 0;
  padding: 0;
}
@media (max-width: 767px) {
  :global(.app-toast.v-snackbar) {
    --notice-top-gap: 16px;
  }
}
/* Ширина и интервалы сохраняют исходную компоновку уведомления; в теме для них нет
   токенов. Цвета, рамка, радиус и тень остаются под управлением темы. */
.source-toast {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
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
  mask: var(--toast-icon) center / contain no-repeat;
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
</style>
