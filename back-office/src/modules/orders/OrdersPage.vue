<template>
  <main class="orders-page">
    <OperationsPageHeader
      ref="header"
      class="orders-page__header"
      title="Заказы"
    >
      <template #actions>
        <button
          v-if="showDateNavigation"
          ref="dateToggle"
          type="button"
          class="orders-page__date-toggle"
          :class="{
            'orders-page__date-toggle--keyboard': !shortQueue && isToday,
          }"
          :aria-controls="footerId"
          :aria-expanded="visible"
          :disabled="filtersDisabled"
          aria-label="Переключить дату заказов"
          title="Переключить дату заказов"
          @click="toggle"
        >
          <img alt="" src="/orders/calendar.svg" width="19" height="19" />
          <span v-if="!isToday">{{ selectedDay.short }}</span>
        </button>
        <button
          v-if="!props.readFailure && !props.invalidAddress"
          class="orders-page__refresh"
          type="button"
          aria-label="Обновить заказы"
          title="Обновить заказы"
          :disabled="loading || props.pendingOrderId !== null"
          @click="emit('refresh')"
        >
          <img :src="REFRESH_ICON" alt="" />
        </button>
      </template>
    </OperationsPageHeader>
    <div class="orders-page__body">
      <div class="orders-page__filter-bar" @scroll.capture="updateFilterScroll">
        <OperationsTabs
          ref="filterTabs"
          class="orders-page__filters"
          :class="{
            'orders-page__filters--more': hasHiddenFilters && !atFilterEnd,
          }"
          :options="filterOptions"
          :model-value="props.filter"
          :disabled="filtersDisabled"
          label="Фильтры заказов"
          @update:model-value="selectFilter"
        />
        <button
          v-if="hasHiddenFilters"
          class="orders-page__icon-button orders-page__more-filters"
          type="button"
          :aria-label="atFilterEnd ? 'К началу фильтров' : 'Другие фильтры'"
          @click="scrollFilters"
        >
          <span
            class="orders-page__chevron"
            :class="{ 'orders-page__chevron--back': atFilterEnd }"
            aria-hidden="true"
          />
        </button>
      </div>
      <div
        v-if="!props.invalidAddress && props.numberSearch !== null"
        class="orders-page__scope"
      >
        <p class="orders-page__number-search">
          Поиск по номеру {{ props.numberSearch }}
        </p>
        <OperationsButton
          label="К заказам"
          kind="secondary"
          compact
          :disabled="filtersDisabled"
          @click="emit('returnToQueue')"
        />
      </div>
      <div
        ref="queueContent"
        class="orders-page__content"
        :class="{ 'orders-page__content--dates': visible }"
        :aria-busy="loading"
        @scroll="onScroll"
        @wheel.passive="onWheel"
        @touchstart.passive="beginTouch"
        @touchmove.passive="moveTouch"
      >
        <div ref="queueItems" class="orders-page__items">
          <OperationsScreenState
            v-if="props.invalidAddress"
            title="Некорректная ссылка"
            description="Вернитесь к заказам и откройте нужную карточку."
            action-label="К заказам"
            announce
            @action="emit('returnToQueue')"
          />
          <OperationsSkeleton
            v-else-if="showQueueSkeleton"
            :label="
              props.selectedOrderId ? 'Загрузка заказа' : 'Загрузка заказов'
            "
            v-bind="
              props.selectedOrderId
                ? SKELETON_SHAPES.card
                : SKELETON_SHAPES.cards
            "
          />
          <OperationsScreenState
            v-else-if="props.readFailure"
            :read-failure="props.readFailure"
            description="Не удалось загрузить заказы. Попробуйте ещё раз."
            :action-disabled="loading || props.pendingOrderId !== null"
            announce
            @action="emit('refresh')"
          />
          <template v-else>
            <slot name="details" />
            <OrderCard
              v-if="props.selectedOrder"
              :order="props.selectedOrder"
              :disabled="props.commandsDisabled"
              :pending="props.selectedOrder.id === props.pendingOrderId"
              linked
              @open-customer="
                (id, trigger) => emit('openCustomer', id, trigger)
              "
              @confirm="emit('confirm', $event)"
              @reject="emit('reject', $event)"
              @ready="emit('ready', $event)"
              @issue="emit('issue', $event)"
            />
            <section
              v-if="showEmptyQueue && props.numberSearch === null"
              class="orders-page__empty"
              role="status"
            >
              <h2>{{ emptyTitle }}</h2>
              <p>{{ selectedDay.label }}</p>
              <OperationsButton
                v-if="props.dayTotal !== 0 && props.filter !== 'all'"
                kind="secondary"
                :label="showAllLabel"
                :disabled="filtersDisabled"
                @click="selectFilter('all')"
              />
              <OperationsButton
                v-else-if="!isToday"
                kind="secondary"
                label="Заказы за сегодня"
                :disabled="filtersDisabled"
                @click="emit('selectDate', null)"
              />
            </section>
            <OperationsScreenState
              v-else-if="showEmptyQueue"
              title="Заказов нет"
            />
            <OrdersQueue
              v-else-if="props.orders.length > 0"
              :orders="props.orders"
              :disabled="props.commandsDisabled"
              :pending-order-id="props.pendingOrderId"
              :linked-order-id="props.selectedOrderId"
              @open-customer="
                (id, trigger) => emit('openCustomer', id, trigger)
              "
              @confirm="emit('confirm', $event)"
              @reject="emit('reject', $event)"
              @ready="emit('ready', $event)"
              @issue="emit('issue', $event)"
            />
          </template>
        </div>
      </div>
      <footer
        v-if="showDateNavigation"
        :id="footerId"
        ref="footer"
        tabindex="-1"
        class="orders-page__footer"
        :class="{ 'orders-page__footer--visible': visible }"
        :inert="!visible"
        @pointerleave="postpone"
        @focusout="postpone"
        @keydown.esc="closeDateNavigation"
        @wheel.passive="onWheel"
      >
        <OrderDatePagination
          v-model:calendar-open="calendarOpen"
          :today="props.today"
          :selected-date="props.selectedDate"
          :disabled="filtersDisabled"
          @select="changeDate"
        />
      </footer>
    </div>
  </main>
</template>

<script setup lang="ts">
import {
  computed,
  onMounted,
  onScopeDispose,
  ref,
  useId,
  useTemplateRef,
  watch,
} from "vue";
import OrderDatePagination from "./components/OrderDatePagination.vue";
import { describeDay } from "./components/order-dates";
import { useOrderDateFooter } from "./useOrderDateFooter";
import OperationsButton from "../../shared/ui/operations/OperationsButton.vue";
import OperationsTabs from "../../shared/ui/operations/OperationsTabs.vue";
import { REFRESH_ICON } from "../../shared/ui/operations/OperationsScreenState.constants";
import OperationsPageHeader from "../../shared/ui/operations/OperationsPageHeader.vue";
import type { OperationsPageHeaderHandle } from "../../shared/ui/operations/OperationsPageHeader.types";
import OperationsScreenState from "../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../shared/ui/operations/OperationsSkeleton.constants";
import OrdersQueue from "./components/OrdersQueue.vue";
import OrderCard from "./components/OrderCard.vue";
import { ORDER_FILTER_OPTIONS } from "./OrdersPage.constants";
import { useOrderRemindersStore } from "./order-reminders.store";
import type {
  OrdersPageProps,
  OrdersPageEmits,
  OrdersPageSlots,
} from "./OrdersPage.types";

const props = defineProps<OrdersPageProps>();
const emit = defineEmits<OrdersPageEmits>();
const reminders = useOrderRemindersStore();
const filterOptions = computed(() => {
  const day = props.selectedDate.replaceAll("-", "");
  const count = [...reminders.byOrder.values()].filter((row) =>
    props.numberSearch !== null
      ? row.number.includes(props.numberSearch.trim())
      : row.number.startsWith(day + "-"),
  ).length;

  if (!count && props.filter !== "attention") {
    return ORDER_FILTER_OPTIONS;
  }

  return [
    ORDER_FILTER_OPTIONS[0],
    {
      id: "attention" as const,
      label: count ? `Требуют внимания (${count})` : "Требуют внимания",
    },
    ...ORDER_FILTER_OPTIONS.slice(1),
  ];
});

defineSlots<OrdersPageSlots>();

const footerId = useId();
const footer = useTemplateRef<HTMLElement>("footer");
const dateToggle = useTemplateRef<HTMLButtonElement>("dateToggle");
const queueItems = useTemplateRef<HTMLElement>("queueItems");
const queueContent = useTemplateRef<globalThis.HTMLElement>("queueContent");
const header = useTemplateRef<OperationsPageHeaderHandle>("header");
const filterTabs = useTemplateRef<{ $el: globalThis.HTMLElement }>(
  "filterTabs",
);
const filterFade = 8;
const hasHiddenFilters = ref(false);
const atFilterEnd = ref(false);
const loading = computed(() => props.phase === "loading");
const isToday = computed(() => props.selectedDate === props.today);
const filtersDisabled = computed(
  () => props.pendingOrderId !== null || props.dialogSuspended,
);
const showQueueSkeleton = computed(
  () =>
    loading.value && props.readFailure !== "offline" && props.foregroundLoading,
);

const showEmptyQueue = computed(
  () =>
    (props.phase === "ready" || loading.value) &&
    props.orders.length === 0 &&
    props.selectedOrderId === null,
);

const selectedDay = computed(() => describeDay(props.selectedDate));
const showDateNavigation = computed(
  () => !props.invalidAddress && props.numberSearch === null,
);
const datesEnabled = computed(
  () => showDateNavigation.value && !filtersDisabled.value,
);
const emptyTitle = computed(() => {
  if (props.filter === "attention") {
    return "Нет заказов, требующих внимания";
  }

  return props.dayTotal === 0 || props.filter === "all"
    ? "В этот день заказов нет"
    : "Заказов с этим статусом нет";
});
const showAllLabel = computed(() =>
  props.dayTotal === null
    ? "Показать все за день"
    : "Показать все за день · " + props.dayTotal,
);

const {
  visible,
  shortQueue,
  calendarOpen,
  hide,
  postpone,
  toggle,
  onScroll,
  onWheel,
  beginTouch,
  moveTouch,
  restoreScroll,
} = useOrderDateFooter(queueContent, queueItems, footer, datesEnabled);

watch(() => props.filter, hide);

function captureScroll() {
  return queueContent.value?.scrollTop ?? 0;
}

function closeDateNavigation() {
  if (!calendarOpen.value) {
    hide();
    dateToggle.value?.focus({ preventScroll: true });
  }
}

function focusHeading() {
  header.value?.focusHeading();
}

function revealOrder(orderId: string) {
  const queue = queueContent.value;
  const card = queue?.querySelector<globalThis.HTMLElement>(
    `#${globalThis.CSS.escape(orderId)}`,
  );

  if (!queue || !card) {
    return false;
  }

  card.focus({ preventScroll: true });

  if (!card.matches(":focus")) {
    return false;
  }

  // У страницы есть собственная область прокрутки. Шапка и фильтры остаются на месте.
  const offset =
    card.getBoundingClientRect().top - queue.getBoundingClientRect().top;
  const margin = Number.parseFloat(
    globalThis.getComputedStyle(card).scrollMarginBlockStart,
  );

  restoreScroll(queue.scrollTop + offset - margin);

  return true;
}

function updateFilterScroll() {
  const tabs = filterTabs.value?.$el;

  if (tabs !== undefined) {
    hasHiddenFilters.value = tabs.scrollWidth > tabs.clientWidth;
    atFilterEnd.value =
      tabs.scrollWidth - tabs.clientWidth - tabs.scrollLeft < 1;
  }
}

// Прокрутка касается только полосы фильтров, позиция самих заказов не меняется.
function alignFilter(
  tabs: globalThis.HTMLElement,
  item: globalThis.HTMLElement,
) {
  const first = tabs.firstElementChild;

  if (first) {
    tabs.scrollLeft =
      item.getBoundingClientRect().left - first.getBoundingClientRect().left;
  }
}

function revealActiveFilter() {
  updateFilterScroll();
  const tabs = filterTabs.value?.$el;
  const active = tabs?.querySelector<globalThis.HTMLElement>(
    'button[aria-pressed="true"]',
  );

  if (!tabs || !active || !hasHiddenFilters.value) {
    return;
  }

  const bounds = tabs.getBoundingClientRect();
  const selected = active.getBoundingClientRect();
  const fade = atFilterEnd.value ? 0 : filterFade;

  if (selected.left < bounds.left || selected.right > bounds.right - fade) {
    alignFilter(tabs, active);
  }
}

function scrollFilters() {
  const tabs = filterTabs.value?.$el;

  if (!tabs) {
    return;
  }

  if (atFilterEnd.value) {
    tabs.scrollLeft = 0;

    return;
  }

  const right = tabs.getBoundingClientRect().right - filterFade;
  const next = [...tabs.querySelectorAll("button")].find(
    (item) => item.getBoundingClientRect().right > right,
  );

  if (next) {
    alignFilter(tabs, next);
  }
}

const filterResizeObserver = new ResizeObserver(revealActiveFilter);

watch(
  [
    () => props.filter,
    () => filterOptions.value.length,
    () => filterOptions.value.find((item) => item.id === props.filter)?.label,
  ],
  revealActiveFilter,
  { flush: "post" },
);

onMounted(() => {
  const tabs = filterTabs.value?.$el;

  if (tabs !== undefined) {
    filterResizeObserver.observe(tabs);
  }
});

onScopeDispose(() => filterResizeObserver.disconnect());

function selectFilter(value: string) {
  const option = filterOptions.value.find(
    (candidate) => candidate.id === value,
  );

  if (option) {
    emit("selectFilter", option.id);
  }
}

function changeDate(date: string) {
  emit("selectDate", date);
  postpone();
}

defineExpose({ captureScroll, restoreScroll, focusHeading, revealOrder });
</script>

<style scoped>
/* Страница владеет геометрией и типографикой; общей шкалы в токенах нет. */
.orders-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  height: 100dvh;
  padding: 24px 24px 0;
  overflow: hidden;
  background: var(--color-surface);
  color: var(--color-foreground);
  font-family: Inter, sans-serif;
}
@media (min-width: 768px) {
  .orders-page__header {
    padding-bottom: 16px;
  }
}
.orders-page__refresh {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-inline-end: -5px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.orders-page__refresh:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.orders-page__refresh:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
.orders-page__body {
  --date-footer-height: 63px;
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.orders-page__filter-bar,
.orders-page__scope {
  flex-shrink: 0;
}
.orders-page__filter-bar {
  display: flex;
  align-items: center;
  background: var(--color-surface);
}
.orders-page__filters {
  min-width: 0;
  padding-block: 5px;
  scrollbar-width: none;
}
.orders-page__filters--more {
  /* Смягчаем край обрезанной вкладки перед стрелкой прокрутки. */
  mask-image: linear-gradient(
    to right,
    var(--color-foreground) calc(100% - v-bind("filterFade + 'px'")),
    transparent
  );
}
.orders-page__filters :deep(.operations-tabs__item) {
  padding-inline: 12px;
}
.orders-page__filters :deep(.operations-tabs__item:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.orders-page__filters
  :deep(.operations-tabs__item[aria-pressed="true"]:focus-visible) {
  outline-color: var(--color-on-primary);
}
.orders-page__icon-button {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 40px;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  cursor: pointer;
}
.orders-page__icon-button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
.orders-page__icon-button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.orders-page__more-filters {
  width: 44px;
  color: var(--color-foreground-muted);
}
.orders-page__chevron {
  width: 7px;
  height: 7px;
  border-top: 1.5px solid currentColor;
  border-right: 1.5px solid currentColor;
  transform: rotate(45deg);
}
.orders-page__chevron--back {
  transform: rotate(-135deg);
}
.orders-page__scope {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  background: var(--color-surface);
}
.orders-page__number-search {
  color: var(--color-foreground-muted);
  font-size: 13px;
  font-weight: 500;
}
.orders-page__date-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding-inline: 5px;
  min-width: 32px;
  min-height: 32px;
  background: none;
  border: 0;
  border-radius: var(--radius-control);
  font-size: 13px;
  font-weight: 550;
  color: var(--color-foreground-muted);
  cursor: pointer;
}
.orders-page__date-toggle[aria-expanded="true"],
.orders-page__date-toggle:hover {
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface));
  color: var(--color-primary);
}
.orders-page__date-toggle--keyboard:not(:focus-visible) {
  position: absolute;
  clip-path: inset(50%);
  pointer-events: none;
  width: 1px;
  height: 1px;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0;
}
.orders-page__date-toggle:focus-visible {
  outline: 2px solid var(--color-primary);
}
.orders-page__content {
  flex: 1;
  min-height: 0;
  min-width: 0;
  margin-inline: -12px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  transition: padding-bottom 0.18s ease;
}
.orders-page__content--dates {
  padding-bottom: var(--date-footer-height);
  scroll-padding-bottom: var(--date-footer-height);
  transition: none;
}
.orders-page__items {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px 16px;
}
.orders-page__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 32px 8px;
  text-align: center;
  min-height: 196px;
}
.orders-page__empty h2 {
  font-size: 17px;
  font-weight: 625;
}
.orders-page__empty p {
  font-size: 14px;
  color: var(--color-foreground-muted);
  margin-bottom: 8px;
}
.orders-page__footer {
  position: absolute;
  z-index: 1;
  inset: auto -24px 0;
  height: var(--date-footer-height);
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  transform: translateY(102%);
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
  transition:
    transform 0.18s ease-in,
    opacity 0.15s,
    visibility 0s 0.18s;
}
.orders-page__footer--visible {
  visibility: visible;
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
  transition:
    transform 0.2s cubic-bezier(0.17, 0.83, 0.27, 1),
    opacity 0.14s;
}
@media (prefers-reduced-motion: reduce) {
  .orders-page__footer,
  .orders-page__content {
    transition: none;
  }
}
@media (max-width: 767px) {
  /* На узком экране прокручивается внутренний блок под шапкой и навигацией. */
  .orders-page {
    height: calc(100dvh - 60px);
    padding: 0;
    overflow: hidden;
    background: var(--color-background);
  }
  .orders-page__refresh {
    width: 44px;
    height: 44px;
    margin-inline-end: -3px;
  }
  .orders-page__body {
    --date-footer-height: 58px;
  }
  .orders-page__date-toggle {
    min-height: 40px;
    min-width: 36px;
    font-size: 12px;
    padding-inline: 4px;
    gap: 4px;
  }
  .orders-page__footer {
    inset-inline: 0;
    border-bottom: 1px solid var(--color-border);
  }
  .orders-page__filters {
    padding-inline: 8px 0;
  }
  .orders-page__scope {
    padding: 0 12px 4px;
  }
  .orders-page__content {
    margin-inline: 0;
  }
  .orders-page__items {
    padding-bottom: 8px;
  }
}
@media (max-width: 365px) {
  .orders-page__filters :deep(.operations-tabs__item) {
    padding-inline: 8px;
    font-size: 12px;
  }
}
</style>
