<template>
  <div class="settings-fields">
    <section class="settings-fields__section" aria-labelledby="settings-hours">
      <h2 id="settings-hours" class="settings-fields__heading">РАБОЧИЕ ЧАСЫ</h2>
      <div class="settings-fields__hours">
        <OperationsInput
          label="Открытие"
          type="time"
          :model-value="props.modelValue.opensAt"
          :disabled="props.disabled"
          required
          @update:model-value="updateField('opensAt', $event)"
        />
        <OperationsInput
          label="Закрытие"
          type="time"
          :model-value="props.modelValue.closesAt"
          :disabled="props.disabled"
          :invalid="Boolean(props.errors?.hours)"
          :described-by="
            props.errors?.hours ? 'settings-hours-error' : undefined
          "
          required
          @update:model-value="updateField('closesAt', $event)"
        />
        <p
          v-if="props.errors?.hours"
          id="settings-hours-error"
          class="settings-fields__error"
        >
          {{ props.errors.hours }}
        </p>
      </div>
    </section>
    <section class="settings-fields__section" aria-labelledby="settings-slots">
      <h2 id="settings-slots" class="settings-fields__heading">СЛОТЫ</h2>
      <div class="settings-fields__capacity">
        <OperationsInput
          label="Вместимость слота (заказов)"
          type="number"
          :model-value="props.modelValue.slotCapacity"
          :disabled="props.disabled"
          required
          step="1"
          :invalid="Boolean(props.errors?.capacity)"
          :described-by="capacityDescription"
          @update:model-value="updateField('slotCapacity', $event)"
        />
        <p id="settings-capacity-help" class="settings-fields__help">
          Сколько активных заказов помещается в один 10-минутный слот
        </p>
        <p
          v-if="props.errors?.capacity"
          id="settings-capacity-error"
          class="settings-fields__error"
        >
          {{ props.errors.capacity }}
        </p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import type { SettingsDraft } from "../settings.types";
import type {
  SettingsFieldsEmits,
  SettingsFieldsProps,
} from "./SettingsFields.types";

const props = defineProps<SettingsFieldsProps>();
const emit = defineEmits<SettingsFieldsEmits>();
const capacityDescription = computed(() =>
  props.errors?.capacity
    ? "settings-capacity-help settings-capacity-error"
    : "settings-capacity-help",
);

function updateField(field: keyof SettingsDraft, value: string) {
  // Полный снимок сохраняет соседние поля; принятие правки остаётся у store.
  emit("update:modelValue", { ...props.modelValue, [field]: value });
}
</script>

<style scoped>
/* Интервалы, внутренняя геометрия и типографика этих двух секций локальны;
   тема предоставляет цвета и радиусы, но не их размеры. */
.settings-fields {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  min-width: 0;
}

.settings-fields__section {
  overflow: clip;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
}

.settings-fields__heading,
.settings-fields__hours,
.settings-fields__capacity {
  /* В макете внутренний блок сохраняет ширину карточки внутри её рамки. */
  width: calc(100% + 2px);
}

.settings-fields__heading {
  margin: 0;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-foreground-muted);
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
}

.settings-fields__hours {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.settings-fields__capacity {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
}

.settings-fields__help {
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 12px;
  font-weight: 400;
  line-height: 16px;
}
.settings-fields__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
  line-height: 20px;
}
</style>
