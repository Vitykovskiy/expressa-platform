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
      <div class="frame reminders">
        <div v-for="field in REMINDER_FIELDS" :key="field.key" class="reminder">
          <label class="reminder__label">
            <span class="reminder__text">
              <strong>{{ field.label }}</strong>
              <span>{{ field.interval }}</span>
            </span>
            <span class="reminder__amount">
              <input
                type="text"
                inputmode="numeric"
                autocomplete="off"
                required
                :value="props.modelValue.orderReminders[field.key]"
                :disabled="props.disabled"
                :aria-invalid="
                  props.errors?.reminders[field.key] ? true : undefined
                "
                :aria-describedby="
                  props.errors?.reminders[field.key] ? field.key : undefined
                "
                @input="updateReminder(field.key, $event)"
              />
              <span>сек</span>
            </span>
          </label>
          <p
            v-if="props.errors?.reminders[field.key]"
            :id="field.key"
            role="alert"
          >
            {{ props.errors.reminders[field.key] }}
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
<script setup lang="ts">
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import { REMINDER_FIELDS } from "../settings.constants";
import type { ReminderKey } from "../settings.types";
import SettingsWeekTable from "./SettingsWeekTable.vue";
import type {
  SettingsFieldsEmits,
  SettingsFieldsProps,
} from "./SettingsFields.types";

const props = defineProps<SettingsFieldsProps>();
const emit = defineEmits<SettingsFieldsEmits>();

function updateReminder(key: ReminderKey, event: globalThis.Event) {
  const current = props.modelValue.orderReminders;
  const input = event.target;

  if (current && input instanceof globalThis.HTMLInputElement) {
    emit("update:modelValue", {
      ...props.modelValue,
      orderReminders: { ...current, [key]: input.value },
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
.reminders {
  padding-inline: 16px;
}
.reminder {
  padding-block: 16px;
}
.reminder + .reminder {
  border-top: 1px solid var(--color-border);
}
.reminder__label {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px;
  align-items: center;
  gap: 12px;
  cursor: text;
}
.reminder__text {
  display: grid;
  min-width: 0;
  gap: 3px;
  overflow-wrap: anywhere;
  color: var(--color-foreground-muted);
  font-size: 13px;
  line-height: 18px;
}
.reminder__text strong {
  color: var(--color-foreground);
  font-size: 15px;
  line-height: 20px;
  font-weight: 550;
  letter-spacing: -0.01em;
}
.reminder__amount {
  --accent: var(--color-primary);
  display: flex;
  align-items: center;
  gap: 6px;
  padding-inline: 6px 12px;
  background: var(--color-background);
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  color: var(--color-foreground-muted);
  font-size: 14px;
}
.reminder__amount input {
  width: 100%;
  min-width: 0;
  height: 42px;
  outline: none;
  color: var(--color-foreground);
  text-align: right;
  font-size: 16px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
}
.reminder__amount:focus-within {
  background: var(--color-surface);
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 10%, transparent);
}
.reminder__amount:has(input[aria-invalid="true"]) {
  --accent: var(--color-danger);
  border-color: var(--accent);
}
.reminder__amount:has(input:disabled) {
  opacity: var(--opacity-disabled);
}
.reminder p,
.field-row p {
  margin: 4px 0 2px;
  color: var(--color-danger);
  text-align: right;
  font-size: 13px;
  line-height: 18px;
}
@container settings (max-width: 420px) {
  .settings-fields {
    --cell: 12px;
  }
  .field-row :deep(.operations-field) {
    grid-template-columns: minmax(0, 1fr) 92px;
  }
}
@media (max-width: 767px) {
  .field-row :deep(input),
  .field-row :deep(select) {
    font-size: 16px;
  }
}
</style>
