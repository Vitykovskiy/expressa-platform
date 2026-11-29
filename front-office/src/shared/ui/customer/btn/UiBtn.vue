<template>
  <v-btn
    v-if="props.to"
    v-bind="$attrs"
    class="ui-btn"
    :class="{
      'ui-btn--empty-state': props.emptyState,
      'ui-btn--loading': props.loading,
      'ui-btn--navigation': props.navigation,
      'ui-btn--navigation-forward':
        props.navigation && props.navigationDirection === 'forward',
    }"
    :aria-busy="props.loading || undefined"
    :disabled="props.disabled || props.loading"
    :to="props.to"
    :type="props.type"
    @click="emit('click', $event)"
  >
    <slot />
    <span
      v-if="props.loading"
      aria-label="Загрузка"
      class="ui-btn__progress"
      role="progressbar"
    />
  </v-btn>
  <button
    v-else
    v-bind="$attrs"
    class="ui-btn"
    :class="{
      'ui-btn--empty-state': props.emptyState,
      'ui-btn--loading': props.loading,
      'ui-btn--navigation': props.navigation,
      'ui-btn--navigation-forward':
        props.navigation && props.navigationDirection === 'forward',
    }"
    :aria-busy="props.loading || undefined"
    :disabled="props.disabled || props.loading"
    :type="props.type"
    @click="emit('click', $event)"
  >
    <slot />
    <span
      v-if="props.loading"
      aria-label="Загрузка"
      class="ui-btn__progress"
      role="progressbar"
    />
  </button>
</template>

<script setup lang="ts">
import { UI_BTN_DEFAULTS } from "./UiBtn.constants";
import type { UiBtnEmits, UiBtnProps } from "./UiBtn.types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<UiBtnProps>(), UI_BTN_DEFAULTS);
const emit = defineEmits<UiBtnEmits>();

defineSlots<{
  default(): unknown;
  loader?(): unknown;
}>();
</script>

<style scoped lang="scss">
.ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: var(--customer-radius-sm);
  font: inherit;
  cursor: pointer;
}

.ui-btn--loading {
  position: relative;
  overflow: hidden;
}

.ui-btn--loading::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(
    100deg,
    transparent 38%,
    var(--customer-color-white-35) 50%,
    transparent 62%
  );
  background-size: 280% 100%;
  background-repeat: no-repeat;
  pointer-events: none;
  animation: customer-action-shimmer 1.4s linear infinite;
  animation-delay: var(--customer-action-shimmer-delay, 0s);
  content: "";
}

.ui-btn__progress {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

@keyframes customer-action-shimmer {
  from {
    background-position: 100% 0;
  }

  to {
    background-position: 0 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-btn--loading::after {
    animation: none;
    background-position: center;
  }
}

.ui-btn:disabled {
  cursor: not-allowed;
  opacity: var(--customer-state-disabled-opacity);
}

.ui-btn:focus-visible {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: 2px;
}

.ui-btn[block] {
  width: 100%;
}

.ui-btn[size="x-large"] {
  min-height: var(--customer-size-control-xl);
}

.ui-btn[variant="text"] {
  min-height: 0;
}

.ui-btn--empty-state {
  padding: var(--customer-space-7) var(--customer-space-15);
  color: var(--customer-background);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: 1.5;
}

.ui-btn--navigation {
  gap: var(--customer-space-5);
  padding: var(--customer-space-5) var(--customer-space-8)
    var(--customer-space-5) var(--customer-space-6);
  color: var(--customer-text);
  background: var(--customer-surface-muted);
  border: 0;
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}

.ui-btn--navigation-forward {
  padding-right: var(--customer-space-6);
  padding-left: var(--customer-space-8);
}

.ui-btn--navigation :slotted(svg) {
  width: var(--customer-font-size-md);
  height: var(--customer-font-size-md);
}

.ui-btn[color="surface"] {
  color: var(--customer-background);
  background: var(--customer-surface);
}

.ui-btn[color="primary"] {
  color: var(--customer-text);
  background: var(--customer-primary);
}

.ui-btn[color="error"] {
  color: var(--customer-danger);
  background: var(--customer-surface);
}
</style>
