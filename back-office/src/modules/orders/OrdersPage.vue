<template>
  <main ref="desktopScroll" class="orders-page">
    <OperationsPageHeader
      ref="header"
      class="orders-page__header"
      title="Заказы"
    >
      <template #actions>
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
          :options="ORDER_FILTER_OPTIONS"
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
      <div v-if="!props.invalidAddress" class="orders-page__scope">
        <template v-if="props.numberSearch !== null">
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
        </template>
        <template v-else>
          <input
            ref="dateInput"
            class="orders-page__date-input"
            type="date"
            aria-label="Дата"
            :value="props.selectedDate"
            :max="props.today"
            :disabled="filtersDisabled"
            @change="changeDate"
          />
          <OperationsButton
            v-if="!isToday"
            class="orders-page__today-button"
            label="Сегодня"
            kind="secondary"
            compact
            :disabled="filtersDisabled"
            @click="returnToToday"
          />
          <span v-else class="orders-page__today">Сегодня</span>
        </template>
        <nav
          v-if="props.pageCount > 1 && !props.readFailure"
          class="orders-page__pagination"
          aria-label="Страницы заказов"
        >
          <button
            class="orders-page__icon-button"
            type="button"
            aria-label="Предыдущая страница заказов"
            :disabled="filtersDisabled || props.page === 1"
            @click="selectPage(props.page - 1)"
          >
            <span
              class="orders-page__chevron orders-page__chevron--back"
              aria-hidden="true"
            />
          </button>
          <span aria-live="polite"
            >{{ props.page }} из {{ props.pageCount }}</span
          >
          <button
            class="orders-page__icon-button"
            type="button"
            aria-label="Следующая страница заказов"
            :disabled="filtersDisabled || props.page === props.pageCount"
            @click="selectPage(props.page + 1)"
          >
            <span class="orders-page__chevron" aria-hidden="true" />
          </button>
        </nav>
      </div>
      <div ref="queueContent" class="orders-page__content" :aria-busy="loading">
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
            props.selectedOrderId ? SKELETON_SHAPES.card : SKELETON_SHAPES.cards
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
            @open-customer="(id, trigger) => emit('openCustomer', id, trigger)"
            @confirm="emit('confirm', $event)"
            @reject="emit('reject', $event)"
            @ready="emit('ready', $event)"
            @issue="emit('issue', $event)"
          />
          <OperationsScreenState v-if="showEmptyQueue" title="Заказов нет" />
          <OrdersQueue
            v-else-if="props.orders.length > 0"
            :orders="props.orders"
            :disabled="props.commandsDisabled"
            :pending-order-id="props.pendingOrderId"
            :linked-order-id="props.selectedOrderId"
            @open-customer="(id, trigger) => emit('openCustomer', id, trigger)"
            @confirm="emit('confirm', $event)"
            @reject="emit('reject', $event)"
            @ready="emit('ready', $event)"
            @issue="emit('issue', $event)"
          />
        </template>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, useTemplateRef } from "vue";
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
import {
  ORDER_FILTER_OPTIONS,
  ORDER_MOBILE_QUERY,
} from "./OrdersPage.constants";
import type {
  OrdersPageProps,
  OrdersPageEmits,
  OrdersPageSlots,
} from "./OrdersPage.types";

const props = defineProps<OrdersPageProps>();
const emit = defineEmits<OrdersPageEmits>();

defineSlots<OrdersPageSlots>();

const desktopScroll = useTemplateRef<globalThis.HTMLElement>("desktopScroll");
const queueContent = useTemplateRef<globalThis.HTMLElement>("queueContent");
const header = useTemplateRef<OperationsPageHeaderHandle>("header");
const filterTabs = useTemplateRef<{ $el: globalThis.HTMLElement }>(
  "filterTabs",
);
const hasHiddenFilters = ref(false);
const atFilterEnd = ref(false);
const dateInput = useTemplateRef<globalThis.HTMLInputElement>("dateInput");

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

function activeScrollElement() {
  return globalThis.matchMedia(ORDER_MOBILE_QUERY).matches
    ? queueContent.value
    : desktopScroll.value;
}

function captureScroll() {
  const surface = activeScrollElement();

  return surface?.scrollTop ?? 0;
}

function restoreScroll(position: number) {
  const surface = activeScrollElement();

  if (surface !== null) {
    surface.scrollTop = position;
  }
}

function focusHeading() {
  header.value?.focusHeading();
}

function revealOrder(orderId: string) {
  const card = queueContent.value?.querySelector<globalThis.HTMLElement>(
    `#${globalThis.CSS.escape(orderId)}`,
  );

  if (!card) {
    return false;
  }

  card.focus({ preventScroll: true });

  if (!card.matches(":focus")) {
    return false;
  }

  card.scrollIntoView({ block: "start", inline: "nearest" });

  return true;
}

function selectPage(page: number) {
  emit("selectPage", page);
  queueContent.value?.scrollTo({ top: 0 });
}

function updateFilterScroll() {
  const tabs = filterTabs.value?.$el;

  if (tabs !== undefined) {
    hasHiddenFilters.value = tabs.scrollWidth > tabs.clientWidth;
    atFilterEnd.value =
      tabs.scrollWidth - tabs.clientWidth - tabs.scrollLeft < 1;
  }
}

function scrollFilters() {
  const tabs = filterTabs.value?.$el;

  if (tabs !== undefined) {
    tabs.scrollBy(atFilterEnd.value ? -tabs.scrollWidth : tabs.clientWidth, 0);
  }
}

const filterResizeObserver = new ResizeObserver(updateFilterScroll);

onMounted(() => {
  const tabs = filterTabs.value?.$el;

  if (tabs !== undefined) {
    filterResizeObserver.observe(tabs);
  }
});

onScopeDispose(() => filterResizeObserver.disconnect());

function selectFilter(value: string) {
  const option = ORDER_FILTER_OPTIONS.find(
    (candidate) => candidate.id === value,
  );

  if (option) {
    emit("selectFilter", option.id);
  }
}

function changeDate() {
  const input = dateInput.value;

  if (input === null) {
    return;
  }

  if (!input.validity.valid || input.value === "") {
    input.value = props.selectedDate;

    return;
  }

  emit("selectDate", input.value);
}

function returnToToday() {
  dateInput.value?.focus();
  emit("selectDate", null);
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
  padding: 24px;
  overflow: auto;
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
  min-width: 0;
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
.orders-page__pagination {
  display: flex;
  align-items: center;
  margin-inline-start: auto;
  white-space: nowrap;
  font-size: 13px;
}
.orders-page__scope {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  background: var(--color-surface);
}
.orders-page__today-button {
  padding-inline: 8px;
}
.orders-page__today,
.orders-page__number-search {
  color: var(--color-foreground-muted);
  font-size: 13px;
  font-weight: 500;
}
.orders-page__date-input {
  min-height: 34px;
  max-width: 100%;
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-background);
  color: var(--color-foreground);
  font:
    400 14px/20px Inter,
    sans-serif;
}
.orders-page__date-input:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.orders-page__date-input:disabled {
  opacity: var(--opacity-disabled);
}
.orders-page__number-search {
  overflow-wrap: anywhere;
}
.orders-page__content {
  display: grid;
  gap: 8px;
  padding-top: 8px;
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
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .orders-page__filter-bar,
  .orders-page__scope {
    flex-shrink: 0;
  }
  .orders-page__filters {
    padding-inline: 12px 0;
  }
  .orders-page__scope {
    padding: 0 12px 4px;
  }
  .orders-page__content {
    flex: 1;
    align-content: start;
    min-height: 0;
    padding: 8px 12px;
    overflow: auto;
  }
}
</style>
