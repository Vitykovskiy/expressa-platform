<template>
  <div class="settings-fields">
    <section
      v-if="props.tab === 'hours'"
      class="frame"
      aria-labelledby="settings-hours"
    >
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
    </section>
    <section v-else-if="props.tab === 'slots'" aria-labelledby="settings-slots">
      <p class="hint">
        Сколько заказов кофейня может выдать за один десятиминутный интервал.
      </p>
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
    <section
      v-else-if="props.modelValue.orderReminders"
      aria-labelledby="settings-reminders"
    >
      <div class="heading">
        <h2>Для бариста</h2>
        <OperationsButton
          kind="secondary"
          class="settings-help"
          label="Как это работает?"
          @click="helpOpen = true"
        />
      </div>
      <ReminderHelp :open="helpOpen" @close="helpOpen = false" />
      <div class="frame">
        <section
          v-for="section in REMINDER_SECTIONS"
          :key="section.title"
          :aria-label="section.title"
        >
          <h3>{{ section.title }}</h3>
          <div v-if="section.mode" class="field-row field-row--mode">
            <OperationsInput
              type="select"
              label="Когда выделять"
              :options="CRITICAL_MODES"
              :model-value="props.modelValue.orderReminders.criticalMode"
              :disabled="
                props.disabled ||
                props.modelValue.orderReminders.criticalNumber === '0'
              "
              @update:model-value="updateMode"
            />
          </div>
          <div
            v-for="field in section.fields"
            :key="field.key"
            :class="['field-row', { 'field-row--duration': field.unit }]"
          >
            <OperationsInput
              type="text"
              :label="field.label"
              inputmode="numeric"
              :required="field.key !== 'maxReminders'"
              :placeholder="field.key === 'maxReminders' ? '—' : ''"
              v-bind="{
                'aria-label': [field.label, field.unit]
                  .filter(Boolean)
                  .join(', '),
              }"
              :model-value="props.modelValue.orderReminders[field.key]"
              :disabled="props.disabled"
              :invalid="Boolean(props.errors?.reminders[field.key])"
              :described-by="
                props.errors?.reminders[field.key] ? field.key : undefined
              "
              @update:model-value="updateReminder(field.key, $event)"
            />
            <span v-if="field.unit" class="field-unit" aria-hidden="true">{{
              field.unit
            }}</span>
            <p v-if="field.key === 'maxReminders'" class="hint">
              Оставьте поле пустым для повторов без ограничения.
            </p>
            <p v-if="field.key === 'criticalNumber'" class="hint">
              0 отключает критические напоминания.
            </p>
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
import { ref } from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import ReminderHelp from "./ReminderHelp.vue";
import { REMINDER_SECTIONS, CRITICAL_MODES } from "../settings.constants";
import type { ReminderKey } from "../settings.types";
import SettingsWeekTable from "./SettingsWeekTable.vue";
import type {
  SettingsFieldsEmits,
  SettingsFieldsProps,
} from "./SettingsFields.types";

const props = defineProps<SettingsFieldsProps>();
const emit = defineEmits<SettingsFieldsEmits>();

const helpOpen = ref(false);

function updateMode(value: string) {
  if (value === "every" || value === "from") {
    updateReminder("criticalMode", value);
  }
}

function updateReminder(key: ReminderKey | "criticalMode", value: string) {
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
.settings-fields {
  --cell: 18px;
  flex: none;
  width: min(100%, 672px);
  min-width: 0;
}
.heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 8px;
  margin-bottom: 10px;
}
h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 24px;
}
.hint {
  margin: 0 0 14px;
  font-size: 14px;
  color: var(--color-foreground-muted);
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
.settings-help {
  min-height: 44px;
  padding-inline: 12px;
  color: var(--color-primary);
}
.field-row--duration :deep(.operations-field__label) {
  white-space: pre-line;
  font-size: 13px;
  line-height: 18px;
  color: var(--color-foreground-muted);
}
.field-row--duration :deep(.operations-field__label)::first-line {
  color: var(--color-foreground);
  font-size: 14px;
  font-weight: 500;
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
.field-row--duration {
  display: grid;
  align-items: center;
}
.field-row--duration .field-unit,
.field-row--duration :deep(.operations-field) {
  grid-area: 1 / 1;
}
.field-row--duration :deep(input) {
  padding-right: 46px;
}
.field-unit {
  justify-self: end;
  z-index: 1;
  margin-right: 12px;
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
.field-row--mode :deep(.operations-field) {
  grid-template-columns: minmax(0, 1fr) minmax(160px, 45%);
}
.field-row .hint {
  color: var(--color-foreground-muted);
  text-align: left;
}
@container settings (max-width: 420px) {
  .settings-fields {
    --cell: 12px;
  }
  .field-row:not(.field-row--mode) :deep(.operations-field) {
    grid-template-columns: minmax(0, 1fr) 92px;
  }
  .field-row--mode :deep(.operations-field) {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .heading h2 {
    font-size: 16px;
  }
}
@media (max-width: 767px) {
  .field-row :deep(input),
  .field-row :deep(select) {
    font-size: 16px;
  }
}
</style>
