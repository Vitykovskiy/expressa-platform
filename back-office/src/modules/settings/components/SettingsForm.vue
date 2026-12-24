<template>
  <form class="settings-form" :aria-busy="props.saving" @submit.prevent="save">
    <div class="settings-form__scroll">
      <SettingsFields
        :model-value="props.modelValue"
        :disabled="props.locked"
        :errors="props.errors"
        @update:model-value="emit('update:modelValue', $event)"
      />
    </div>
    <footer class="settings-form__footer">
      <OperationsButton
        class="settings-form__save"
        :label="saveLabel"
        type="submit"
        :disabled="!props.canSave"
      />
    </footer>
  </form>
</template>

<script setup lang="ts">
import { computed } from "vue";
import SettingsFields from "./SettingsFields.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import type {
  SettingsFormEmits,
  SettingsFormProps,
} from "./SettingsForm.types";

const props = defineProps<SettingsFormProps>();
const emit = defineEmits<SettingsFormEmits>();

const saveLabel = computed(() => (props.saving ? "Сохранение…" : "Сохранить"));

function save() {
  if (!props.canSave) {
    return;
  }

  emit("save");
}
</script>

<style scoped>
.settings-form {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  background: var(--color-surface);
  color: var(--color-foreground);
}

.settings-form__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  container: settings / inline-size;
  min-height: 0;
  padding: 28px var(--settings-gutter) 32px;
  overflow: auto;
}

.settings-form__save {
  min-height: 44px;
  min-width: 128px;
}

@media (min-width: 768px) {
  .settings-form__footer {
    position: absolute;
    top: 20px;
    right: var(--settings-gutter);
  }
}

@media (max-width: 767px) {
  .settings-form__scroll {
    padding: 16px;
  }

  .settings-form__footer {
    flex-shrink: 0;
    padding: 12px 16px;
    border-top: 1px solid var(--color-border);
    background: var(--color-surface);
  }
  .settings-form__save {
    width: 100%;
  }
}
</style>
