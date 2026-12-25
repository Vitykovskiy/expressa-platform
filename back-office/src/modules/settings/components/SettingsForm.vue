<template>
  <form class="settings-form" :aria-busy="props.saving" @submit.prevent="save">
    <div role="tablist" aria-label="Разделы настроек" class="settings-tabs">
      <button
        v-for="({ key, label }, index) in tabs"
        :id="'settings-' + key"
        :key="key"
        type="button"
        role="tab"
        :aria-selected="tab === key"
        :aria-controls="'panel-' + key"
        :aria-label="invalid[key] ? label + ', есть ошибка' : label"
        :class="{ 'settings-tabs__invalid': invalid[key] }"
        :tabindex="tab === key ? 0 : -1"
        @click="tab = key"
        @keydown.left.prevent="selectTab(index - 1)"
        @keydown.right.prevent="selectTab(index + 1)"
        @keydown.home.prevent="selectTab(0)"
        @keydown.end.prevent="selectTab(-1)"
      >
        {{ label }}
      </button>
    </div>
    <div
      v-for="{ key } in tabs"
      v-show="tab === key"
      :id="'panel-' + key"
      :key="key"
      role="tabpanel"
      :aria-labelledby="'settings-' + key"
      class="settings-form__scroll"
    >
      <SettingsFields
        v-if="tab === key"
        :tab="key"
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
import { computed, ref, watch } from "vue";
import { SETTINGS_TABS } from "../settings.constants";
import type { SettingsTab } from "../settings.types";
import SettingsFields from "./SettingsFields.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import type {
  SettingsFormEmits,
  SettingsFormProps,
} from "./SettingsForm.types";

const props = defineProps<SettingsFormProps>();
const emit = defineEmits<SettingsFormEmits>();

const tab = ref<SettingsTab>("hours");
const tabs = computed(() =>
  SETTINGS_TABS.filter(
    ({ key }) => key !== "reminders" || props.modelValue.orderReminders,
  ),
);
const invalid = computed(() => ({
  hours: props.errors?.hours.some((day) => day.message),
  slots: Boolean(props.errors?.capacity),
  reminders: Boolean(
    props.errors && Object.keys(props.errors.reminders).length,
  ),
}));

watch(tabs, (items) => {
  if (!items.some(({ key }) => tab.value === key)) {
    tab.value = "hours";
  }
});

function selectTab(index: number) {
  const items = tabs.value;
  const next = items[(index + items.length) % items.length];

  if (next) {
    tab.value = next.key;
    globalThis.document.getElementById("settings-" + next.key)?.focus();
  }
}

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

.settings-tabs {
  display: flex;
  flex: none;
  gap: clamp(12px, 3vw, 32px);
  margin: 10px var(--settings-gutter) 0;
  border-bottom: 1px solid var(--color-border);
}
.settings-tabs button {
  min-height: 44px;
  margin: 0 0 -1px;
  border-bottom: 2px solid transparent;
  color: var(--color-foreground-muted);
  font-size: 15px;
  font-weight: 500;
  line-height: 18px;
  cursor: pointer;
}
.settings-tabs button[aria-selected="true"] {
  color: var(--color-primary);
  border-bottom-color: currentColor;
}
.settings-tabs button.settings-tabs__invalid {
  color: var(--color-danger);
}
.settings-tabs button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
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
  .settings-tabs {
    margin: 0 16px;
    justify-content: space-between;
    gap: 6px;
  }
  .settings-tabs button {
    font-size: clamp(13px, 3.8vw, 15px);
  }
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
