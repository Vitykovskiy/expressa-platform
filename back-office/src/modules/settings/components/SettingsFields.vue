<template>
  <div class="settings-fields">
    <div class="settings-fields__schedule">
      <section aria-labelledby="settings-hours">
        <h2 id="settings-hours">Рабочие часы</h2>
        <div class="frame">
          <SettingsWeekTable
            :weekly-hours="props.modelValue.weeklyHours"
            :disabled="props.disabled"
            :errors="props.errors?.hours"
            @update="
              emit('update:modelValue', {
                ...props.modelValue,
                weeklyHours: $event,
              })
            "
          />
        </div>
      </section>
      <section aria-labelledby="settings-slots">
        <h2 id="settings-slots">Слоты выдачи</h2>
        <div class="frame">
          <div class="field-row">
            <OperationsInput
              label="Заказов за 10 минут"
              type="number"
              step="1"
              inputmode="numeric"
              required
              :model-value="props.modelValue.slotCapacity"
              :disabled="props.disabled"
              :invalid="Boolean(props.errors?.capacity)"
              :described-by="
                props.errors?.capacity ? 'settings-capacity-error' : undefined
              "
              @update:model-value="
                emit('update:modelValue', {
                  ...props.modelValue,
                  slotCapacity: $event,
                })
              "
            />
            <p
              v-if="props.errors?.capacity"
              id="settings-capacity-error"
              role="alert"
            >
              {{ props.errors.capacity }}
            </p>
          </div>
        </div>
      </section>
    </div>
    <section
      v-if="props.modelValue.orderReminders"
      aria-labelledby="settings-reminders"
    >
      <h2 id="settings-reminders">Напоминания о заказах</h2>
      <div class="frame">
        <section
          v-for="section in REMINDER_SECTIONS"
          :key="section.title"
          :aria-label="section.title"
        >
          <h3>
            {{ section.title }}
            <span v-if="section.fromCreation">С оформления</span>
          </h3>
          <div
            v-for="field in section.fields"
            :key="field.key"
            class="field-row field-row--duration"
          >
            <OperationsInput
              type="number"
              :label="field.label"
              step="1"
              inputmode="numeric"
              required
              v-bind="{
                'aria-label': [section.title, field.label, field.unit].join(
                  ', ',
                ),
                min: field.min,
                max: field.max,
              }"
              :model-value="props.modelValue.orderReminders[field.key]"
              :disabled="props.disabled"
              :invalid="Boolean(props.errors?.reminders[field.key])"
              :described-by="
                props.errors?.reminders[field.key] ? field.key : undefined
              "
              @update:model-value="updateReminder(field.key, $event)"
            />
            <span class="field-unit" aria-hidden="true">{{ field.unit }}</span>
            <p
              v-if="props.errors?.reminders[field.key]"
              :id="field.key"
              role="alert"
            >
              {{ props.errors.reminders[field.key] }}
            </p>
          </div>
        </section>
      </div>
    </section>
  </div>
</template>
<script setup lang="ts">
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import { REMINDER_SECTIONS } from "../settings.constants";
import type { ReminderKey } from "../settings.types";
import SettingsWeekTable from "./SettingsWeekTable.vue";
import type {
  SettingsFieldsEmits,
  SettingsFieldsProps,
} from "./SettingsFields.types";

const props = defineProps<SettingsFieldsProps>();
const emit = defineEmits<SettingsFieldsEmits>();

function updateReminder(key: ReminderKey, value: string) {
  const current = props.modelValue.orderReminders;

  if (current) {
    emit("update:modelValue", {
      ...props.modelValue,
      orderReminders: { ...current, [key]: value },
    });
  }
}
</script>

<style scoped>
.settings-fields,
.settings-fields__schedule {
  display: grid;
  align-items: start;
  gap: 28px;
  min-width: 0;
}
.settings-fields {
  --cell: 18px;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: clamp(24px, 2.25vw, 40px);
}
h2 {
  margin: 0 0 12px;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.32px;
  line-height: 24px;
}
.frame {
  overflow: clip;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-surface);
  background: var(--color-surface);
}
h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  padding: 12px var(--cell);
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  background: var(--color-background);
}
h3 span {
  font-size: 13px;
  font-weight: 400;
  color: var(--color-foreground-muted);
  text-align: right;
}
.frame section + section,
.frame section .field-row {
  border-top: 1px solid var(--color-border);
}
.field-row {
  position: relative;
  padding: 6px var(--cell);
}
.field-row :deep(.operations-field) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 102px;
  align-items: center;
  gap: 8px;
}
.field-row :deep(.operations-field__label) {
  font-weight: 400;
  font-size: 14px;
  line-height: 20px;
  color: var(--color-foreground);
}
.field-row :deep(input) {
  font-variant-numeric: tabular-nums;
  appearance: textfield;
  text-align: right;
}
.field-row :deep(input::-webkit-inner-spin-button),
.field-row :deep(input::-webkit-outer-spin-button) {
  appearance: none;
}
.field-row--duration :deep(input) {
  padding-right: 46px;
}
.field-unit {
  position: absolute;
  top: 17px;
  display: block;
  right: calc(var(--cell) + 12px);
  line-height: 20px;
  font-size: 13px;
  color: var(--color-foreground-muted);
  pointer-events: none;
}
.field-row p {
  margin: 4px 0 2px;
  color: var(--color-danger);
  text-align: right;
  font-size: 13px;
  line-height: 18px;
}
@container settings (max-width: 735px) {
  .settings-fields {
    grid-template-columns: minmax(0, 1fr);
    width: 100%;
  }
}
@container settings (max-width: 420px) {
  .settings-fields {
    --cell: 12px;
  }
  .field-row :deep(.operations-field) {
    grid-template-columns: minmax(0, 1fr) 96px;
  }
  h3 {
    font-size: 14px;
  }
  h3 span {
    font-size: 12px;
  }
}
@media (max-width: 767px) {
  .field-row :deep(input) {
    font-size: 16px;
  }
  .settings-fields,
  .settings-fields__schedule {
    gap: 22px;
  }
  h2 {
    font-size: 17px;
    margin-bottom: 10px;
  }
}
</style>
