<template>
  <label class="choice" :class="{ 'choice--switch': isSwitch }">
    <input
      type="checkbox"
      :role="isSwitch ? 'switch' : undefined"
      :checked="props.modelValue"
      :disabled="props.disabled"
      :aria-label="props.label"
      :aria-describedby="props.hint ? hintId : undefined"
      @change="emit('update:modelValue', !props.modelValue)"
    />
    <span class="mark" aria-hidden="true">
      <svg v-if="!isSwitch" viewBox="0 0 16 16">
        <path d="m3.25 8.25 3 3 6.5-6.5" />
      </svg>
    </span>
    <span class="copy">
      {{ props.label }}
      <small v-if="props.hint" :id="hintId">{{ props.hint }}</small>
    </span>
  </label>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import type {
  CatalogChoiceProps,
  CatalogChoiceEmits,
} from "./CatalogChoice.types";

const props = defineProps<CatalogChoiceProps>();
const emit = defineEmits<CatalogChoiceEmits>();
const hintId = useId();
const isSwitch = computed(() => props.kind === "switch");
</script>

<style scoped>
.choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: var(--control-size);
  min-width: 0;
  color: var(--color-foreground);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
}
.copy {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  font-weight: 400;
  line-height: 17px;
  color: var(--color-foreground-muted);
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: inherit;
}
.mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1.5px
    color-mix(in srgb, var(--color-foreground-muted) 50%, transparent);
}
svg {
  width: 17px;
  fill: none;
  stroke: var(--color-on-primary);
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
  transform: scale(0.7);
  opacity: 0;
}
.choice--switch .mark {
  order: 1;
  width: 38px;
  height: 22px;
  padding: 3px;
  border-radius: 20px;
  justify-items: start;
  box-shadow: none;
  background: color-mix(
    in srgb,
    var(--color-foreground-muted) 34%,
    var(--color-surface)
  );
}
.choice--switch .mark::before {
  content: "";
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--color-on-primary);
  box-shadow: 0 1px 3px #0003;
}
input:checked + .mark {
  box-shadow: none;
  background: var(--color-primary);
}
input:checked + .mark svg {
  transform: scale(1);
  opacity: 1;
}
input:checked + .mark::before {
  transform: translateX(16px);
}
.choice:has(:disabled) {
  cursor: default;
  opacity: var(--opacity-disabled);
}
input:focus-visible + .mark {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
@media (hover: hover) {
  .choice:hover input:enabled:not(:focus-visible) + .mark {
    outline: 4px solid var(--catalog-tint);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .mark,
  .mark::before,
  svg {
    transition:
      background-color 0.16s,
      opacity 0.15s,
      transform 0.16s;
  }
}
@media (forced-colors: active) {
  .mark {
    border: 1px solid ButtonText;
  }
  input:checked + .mark {
    background: Highlight;
  }
  .choice--switch .mark::before {
    background: ButtonText;
  }
  svg {
    stroke: HighlightText;
  }
}
</style>
