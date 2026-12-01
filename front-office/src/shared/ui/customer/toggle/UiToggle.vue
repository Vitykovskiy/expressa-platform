<template>
  <UiBtn
    v-bind="$attrs"
    class="ui-toggle"
    type="button"
    role="switch"
    :aria-label="props.label"
    :aria-checked="props.modelValue === true"
    :disabled="props.disabled"
    :loading="props.loading"
    @click="change"
  >
    <span class="ui-toggle__track" aria-hidden="true">
      <span class="ui-toggle__thumb" />
    </span>
  </UiBtn>
</template>

<script setup lang="ts">
import UiBtn from "../btn/UiBtn.vue";
import { UI_TOGGLE_DEFAULTS } from "./UiToggle.constants";
import type { UiToggleEmits, UiToggleProps } from "./UiToggle.types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<UiToggleProps>(), UI_TOGGLE_DEFAULTS);
const emit = defineEmits<UiToggleEmits>();

function change(): void {
  if (!props.loading && !props.disabled) {
    emit("update:modelValue", props.modelValue !== true);
  }
}
</script>

<style scoped>
.ui-toggle {
  flex: 0 0 44px;
  width: 44px;
  border-radius: var(--customer-radius-pill);
}

.ui-toggle__track {
  display: flex;
  align-items: center;
  width: var(--customer-size-control-lg);
  height: var(--customer-space-13);
  padding-inline: var(--customer-space-3);
  background: var(--customer-surface-account-preference);
  border: 1px solid var(--customer-text-on-surface);
  border-radius: var(--customer-radius-pill);
}

.ui-toggle__thumb {
  width: var(--customer-space-9);
  height: var(--customer-space-9);
  background: var(--customer-text-on-surface);
  border-radius: var(--customer-radius-round);
}

.ui-toggle[aria-checked="true"] .ui-toggle__track {
  justify-content: flex-end;
  background: var(--customer-background);
  border-color: var(--customer-background);
}

.ui-toggle[aria-checked="true"] .ui-toggle__thumb {
  background: var(--customer-surface);
}
</style>
