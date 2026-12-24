<template>
  <table class="settings-week" aria-labelledby="settings-hours">
    <thead>
      <tr>
        <th scope="col">День</th>
        <th scope="col">Открытие</th>
        <th scope="col">Закрытие</th>
      </tr>
    </thead>
    <tbody v-for="(day, index) in props.weeklyHours" :key="index">
      <tr>
        <th scope="row" :abbr="SETTINGS_WEEKDAYS[index]?.full">
          {{ SETTINGS_WEEKDAYS[index]?.short }}
        </th>
        <td v-for="field in TIME_FIELDS" :key="field.key">
          <OperationsInput
            type="time"
            inputmode="numeric"
            placeholder="ЧЧ:ММ"
            :label="`${SETTINGS_WEEKDAYS[index]?.full}, ${field.label}`"
            hide-label
            :model-value="day[field.key]"
            :disabled="props.disabled"
            :invalid="Boolean(props.errors?.[index]?.[field.key])"
            :described-by="
              props.errors?.[index]?.[field.key]
                ? `day-hours-error-${index}`
                : undefined
            "
            required
            @update:model-value="updateTime(index, field.key, $event)"
          />
        </td>
      </tr>
      <tr v-if="props.errors?.[index]?.message">
        <td
          :id="`day-hours-error-${index}`"
          colspan="3"
          class="settings-week__error"
        >
          {{ props.errors[index]?.message }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import { SETTINGS_WEEKDAYS, TIME_FIELDS } from "../settings.constants";
import type { DailyHours } from "../settings.types";
import type {
  SettingsWeekTableProps,
  SettingsWeekTableEmits,
} from "./SettingsWeekTable.types";

const props = defineProps<SettingsWeekTableProps>();
const emit = defineEmits<SettingsWeekTableEmits>();

function updateTime(index: number, field: keyof DailyHours, value: string) {
  emit(
    "update",
    props.weeklyHours.map((day, row) =>
      row === index ? { ...day, [field]: value } : day,
    ),
  );
}
</script>

<style scoped>
.settings-week {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 14px;
  text-align: left;
}
.settings-week th,
.settings-week td {
  padding: 6px;
}
.settings-week th {
  font-weight: 500;
}
.settings-week th:first-child {
  width: 20%;
  padding-left: var(--cell);
}
.settings-week th:last-child,
.settings-week td:last-child {
  padding-right: var(--cell);
}
.settings-week thead th {
  font-size: 13px;
  color: var(--color-foreground-muted);
  line-height: 20px;
  padding-top: 12px;
  padding-bottom: 12px;
}
.settings-week tbody {
  border-top: 1px solid var(--color-border);
}
.settings-week .settings-week__error {
  padding: 0 var(--cell) 8px;
  color: var(--color-danger);
  font-size: 13px;
  line-height: 20px;
}
.settings-week :deep(input) {
  font-variant-numeric: tabular-nums;
}
@container settings (max-width: 400px) {
  .settings-week th,
  .settings-week td {
    padding-inline: 4px;
  }
}
</style>
