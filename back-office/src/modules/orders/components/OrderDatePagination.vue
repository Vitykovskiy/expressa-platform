<template>
  <nav class="date-pages" aria-label="Дата создания заказов">
    <button
      class="date-pages__month"
      type="button"
      aria-haspopup="dialog"
      :aria-label="'Выбрать дату, ' + selected.label"
      :disabled="props.disabled"
      @click="openCalendar"
    >
      <img alt="" src="/orders/calendar.svg" width="18" height="18" />
      <span class="date-pages__month-full">{{
        monthTitle(props.selectedDate)
      }}</span>
      <span class="date-pages__month-short">{{ selected.month }}</span>
    </button>
    <div class="date-pages__strip">
      <button
        type="button"
        class="date-pages__arrow"
        aria-label="Предыдущий день"
        :disabled="props.disabled"
        @click="select(moveDay(props.selectedDate, -1))"
      />
      <button
        v-for="day in days"
        :key="day.iso"
        type="button"
        class="date-pages__day"
        :class="{ 'date-pages__today': day.iso === props.today }"
        :aria-current="props.selectedDate === day.iso ? 'date' : undefined"
        :aria-label="
          day.iso === props.today ? 'Сегодня, ' + day.label : day.label
        "
        :disabled="props.disabled"
        @click="select(day.iso)"
      >
        <span>{{
          day.month === selected.month ? day.weekday : day.month
        }}</span>
        <strong>{{ day.number }}</strong>
      </button>
      <button
        type="button"
        class="date-pages__arrow date-pages__arrow--next"
        aria-label="Следующий день"
        :disabled="props.disabled || props.selectedDate >= props.today"
        @click="select(moveDay(props.selectedDate, 1))"
      />
    </div>
    <button
      type="button"
      class="date-pages__return"
      :class="{ 'date-pages__return--near': days.at(-1)?.iso === props.today }"
      :disabled="props.disabled || props.selectedDate === props.today"
      @click="select(props.today)"
    >
      Сегодня
    </button>
  </nav>
  <OperationsModal
    :open="calendarOpen"
    :width="356"
    title="Выберите дату"
    layout="confirmation"
    @close="calendarOpen = false"
  >
    <template #header="{ titleId }">
      <div class="calendar-heading">
        <button
          type="button"
          class="date-pages__arrow"
          aria-label="Предыдущий месяц"
          @click="month = monthStart(month, -1)"
        />
        <h2 :id="titleId" aria-live="polite">{{ monthTitle(month) }}</h2>
        <button
          type="button"
          class="date-pages__arrow date-pages__arrow--next"
          aria-label="Следующий месяц"
          :disabled="month >= monthStart(props.today)"
          @click="month = monthStart(month, 1)"
        />
      </div>
    </template>
    <div class="calendar-grid">
      <span v-for="weekday in WEEKDAYS" :key="weekday" aria-hidden="true">{{
        weekday
      }}</span>
      <button
        v-for="day in calendarDays(month)"
        :key="day.iso"
        type="button"
        :aria-label="day.label"
        :aria-current="props.selectedDate === day.iso ? 'date' : undefined"
        :disabled="props.disabled || day.iso > props.today"
        :class="{
          'calendar-grid__other': monthStart(day.iso) !== month,
          'date-pages__today': day.iso === props.today,
        }"
        @click="select(day.iso)"
      >
        {{ day.number }}
      </button>
    </div>
    <template #actions>
      <OperationsButton
        kind="ghost"
        label="Сегодня"
        compact
        :disabled="props.disabled"
        @click="select(props.today)"
      />
      <OperationsButton
        kind="ghost"
        label="Закрыть"
        compact
        @click="calendarOpen = false"
      />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref } from "vue";
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import { DATE_FOOTER_WIDE, WEEKDAYS } from "./OrderDatePagination.constants";
import type {
  OrderDatePaginationProps,
  OrderDatePaginationEmits,
} from "./OrderDatePagination.types";
import {
  calendarDays,
  dateStrip,
  describeDay,
  monthStart,
  monthTitle,
  moveDay,
} from "./order-dates";

const props = defineProps<OrderDatePaginationProps>();
const emit = defineEmits<OrderDatePaginationEmits>();
const calendarOpen = defineModel<boolean>("calendarOpen", { required: true });
const month = ref(monthStart(props.selectedDate));
const viewport = globalThis.matchMedia(DATE_FOOTER_WIDE);
const wide = ref(viewport.matches);

function resize() {
  wide.value = viewport.matches;
}

viewport.addEventListener("change", resize);
onScopeDispose(() => viewport.removeEventListener("change", resize));

const selected = computed(() => describeDay(props.selectedDate));
const days = computed(() =>
  dateStrip(props.selectedDate, props.today, wide.value),
);

function openCalendar() {
  month.value = monthStart(props.selectedDate);
  calendarOpen.value = true;
}

function select(iso: string) {
  if (!props.disabled && iso <= props.today) {
    calendarOpen.value = false;
    emit("select", iso);
  }
}
</script>

<style scoped>
.date-pages,
.calendar-heading,
.date-pages__strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.date-pages {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  padding: 0 20px;
  height: 100%;
  font-size: 13px;
}
.date-pages button,
.calendar-heading button,
.calendar-grid button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  background: transparent;
  border: 0;
  border-radius: var(--radius-control);
  min-height: 40px;
  padding: 0;
  cursor: pointer;
  font-weight: 550;
}
.date-pages button:disabled,
.calendar-heading button:disabled,
.calendar-grid button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.date-pages button:focus-visible,
.calendar-heading button:focus-visible,
.calendar-grid button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}
.date-pages .date-pages__month {
  justify-self: start;
  gap: 6px;
  padding: 0 4px;
  white-space: nowrap;
}
.date-pages__month-full::after,
.date-pages__arrow::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(135deg);
}
.date-pages__month-full::after {
  margin: 0 3px 3px 8px;
  transform: rotate(45deg);
  color: var(--color-foreground-muted);
}
.date-pages__month-short {
  display: none;
}
.date-pages .date-pages__return {
  justify-self: end;
  padding: 0 8px;
  color: var(--color-primary);
}
.date-pages .date-pages__return:disabled {
  color: var(--color-foreground-muted);
  opacity: 1;
}
.date-pages__arrow {
  width: 34px;
}
.date-pages__arrow--next::before {
  transform: rotate(-45deg);
}
.date-pages .date-pages__day {
  flex-direction: column;
  gap: 1px;
  min-height: 44px;
  width: 43px;
  background: var(--color-background);
}
.date-pages__day span {
  color: var(--color-foreground-muted);
  font-size: 11px;
  line-height: 13px;
  font-weight: 500;
}
.date-pages__day strong {
  font-size: 15px;
  font-weight: 620;
  line-height: 19px;
}
.calendar-heading h2 {
  font-size: 16px;
  font-weight: 630;
}
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}
.calendar-grid span {
  text-align: center;
  color: var(--color-foreground-muted);
  font-size: 12px;
  padding-bottom: 4px;
}
.calendar-grid button {
  font-size: 14px;
}
.calendar-grid__other {
  color: var(--color-foreground-muted);
}
.date-pages .date-pages__today,
.calendar-grid .date-pages__today {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface));
}
.date-pages [aria-current],
.calendar-grid [aria-current] {
  color: var(--color-on-primary);
  background: var(--color-primary);
}
.date-pages .date-pages__today span,
.date-pages [aria-current] span {
  color: inherit;
}
@media (hover: hover) {
  .date-pages button:enabled:not([aria-current]):hover,
  .calendar-heading button:enabled:hover,
  .calendar-grid button:enabled:not([aria-current]):hover {
    color: var(--color-primary);
    background: color-mix(
      in srgb,
      var(--color-primary) 9%,
      var(--color-surface)
    );
  }
}
@media (min-width: 768px) and (max-width: 1090px) {
  .date-pages {
    display: flex;
    padding: 0 12px;
    font-size: 12px;
  }
  .date-pages .date-pages__day {
    width: 40px;
  }
  .date-pages__arrow {
    width: 30px;
  }
  .date-pages__month-full::after {
    display: none;
  }
}
@media (max-width: 767px) {
  .date-pages {
    display: flex;
    padding: 0 10px;
    max-width: 610px;
    margin: auto;
  }
  .date-pages .date-pages__month {
    flex-direction: column;
    gap: 2px;
    width: 40px;
    min-height: 44px;
  }
  .date-pages__month-short {
    display: block;
    text-transform: capitalize;
    font-size: 11px;
    line-height: 14px;
  }
  .date-pages__month-full,
  .date-pages .date-pages__return--near {
    display: none;
  }
  .date-pages__strip {
    flex: 1;
    min-width: 0;
    justify-content: center;
  }
  .date-pages .date-pages__day {
    flex: 1;
    min-width: 0;
    max-width: 65px;
  }
  .date-pages .date-pages__return {
    padding: 0 4px;
  }
  .date-pages .date-pages__arrow {
    min-height: 44px;
  }
}
@media (max-width: 360px) {
  .date-pages {
    padding-inline: 6px;
    gap: 2px;
    font-size: 12px;
  }
  .date-pages .date-pages__month {
    width: 34px;
  }
  .date-pages__strip {
    gap: 3px;
  }
  .date-pages__arrow {
    width: 28px;
  }
}
</style>
