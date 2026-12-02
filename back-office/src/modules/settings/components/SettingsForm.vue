<template>
  <form class="settings-form" :aria-busy="props.saving" @submit.prevent="save">
    <div class="settings-form__scroll">
      <SettingsFields
        :model-value="props.modelValue"
        :disabled="fieldsDisabled"
        :errors="props.errors"
        @update:model-value="emit('update:modelValue', $event)"
      />
    </div>
    <footer class="settings-form__footer">
      <OperationsButton
        class="settings-form__save"
        :label="saveLabel"
        type="submit"
        :disabled="saveDisabled"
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

const fieldsDisabled = computed(() => props.saving || props.locked);
const saveDisabled = computed(() => props.saving || !props.canSave);
const saveLabel = computed(() => (props.saving ? "Сохранение…" : "Сохранить"));

function save() {
  if (saveDisabled.value) {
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
  gap: 24px;
  min-height: 0;
  padding: 32px 24px 24px;
  overflow: auto;
}

.settings-form__footer {
  flex-shrink: 0;
  margin-bottom: 24px;
  padding: 16px 16px 0;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
}

.settings-form__save {
  width: 100%;
  min-height: 40px;
}

@media (max-width: 767px) {
  .settings-form {
    background: var(--color-background);
  }

  .settings-form__scroll {
    padding: 16px;
  }

  .settings-form__footer {
    margin-bottom: 0;
  }
}
</style>
