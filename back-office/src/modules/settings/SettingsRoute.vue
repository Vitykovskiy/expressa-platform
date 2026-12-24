<template>
  <section class="settings-route" aria-label="Настройки">
    <OperationsPageHeader class="settings-route__header" title="Настройки" />
    <div
      v-if="loading || showReadFailure"
      ref="recovery"
      class="settings-route__initial"
      tabindex="-1"
    >
      <OperationsSkeleton
        v-if="loading && readFailure !== 'offline'"
        label="Загрузка настроек"
        v-bind="SKELETON_SHAPES.fields"
      />
      <OperationsScreenState
        v-else-if="readFailure"
        :read-failure="readFailure"
        description="Не удалось загрузить настройки. Попробуйте ещё раз."
        :action-disabled="loading"
        announce
        @action="settings.refresh"
      />
    </div>
    <SettingsForm
      v-else-if="settings.draft"
      :model-value="settings.draft"
      :saving="settings.saving"
      :can-save="settings.canSave"
      :locked="settings.editingDisabled"
      :errors="settings.fieldErrors"
      @update:model-value="settings.updateDraft"
      @save="settings.save"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, useTemplateRef, watch } from "vue";
import { useSettingsStore } from "./settings.store";
import SettingsForm from "./components/SettingsForm.vue";
import OperationsPageHeader from "../../shared/ui/operations/OperationsPageHeader.vue";
import OperationsScreenState from "../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../shared/ui/operations/OperationsSkeleton.constants";
import { ONLINE_STATUS } from "../../shared/ui/operations/useOperationsReadState.constants";
import type { OperationsReadFailure } from "../../shared/ui/operations/OperationsScreenState.types";

const settings = useSettingsStore();
const online = inject(ONLINE_STATUS);
const recovery = useTemplateRef<globalThis.HTMLElement>("recovery");

const loading = computed(
  () => settings.phase === "loading" || settings.phase === "idle",
);
const readFailure = computed<OperationsReadFailure | null>(() => {
  if (online?.value === false) {
    return "offline";
  }

  return settings.readFailed ? "unavailable" : null;
});

// Ожидание уже отправленной записи имеет приоритет над восстановлением чтения.
const showReadFailure = computed(
  () => readFailure.value !== null && !settings.saving,
);

watch(
  showReadFailure,
  (visible) => {
    if (visible && settings.draft !== null) {
      recovery.value?.focus({ preventScroll: true });
    }
  },
  { flush: "post" },
);
</script>

<style scoped>
.settings-route {
  display: flex;
  flex-direction: column;
  position: relative;
  --settings-gutter: clamp(24px, 2.25vw, 40px);
  width: min(100%, 1280px);
  height: 100%;
  margin: 0 auto;
  background: var(--color-surface);
}

.settings-route__header {
  min-height: 44px;
  margin: 20px var(--settings-gutter) 0;
  padding-right: 160px;
}

.settings-route__initial {
  min-height: 0;
  padding: 24px;
  outline: none;
  overflow: auto;
}

@media (max-width: 767px) {
  .settings-route {
    width: 100%;
  }

  .settings-route__header {
    margin: 0;
    padding-right: 0;
  }

  .settings-route__initial {
    padding: 16px;
  }
}
</style>
