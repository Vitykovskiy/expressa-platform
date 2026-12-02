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
    <div ref="mobileScroll" class="orders-page__scroll">
      <OperationsTabs
        class="orders-page__filters"
        :options="ORDER_FILTER_OPTIONS"
        :model-value="props.filter"
        :disabled="props.pendingOrderId !== null || props.dialogSuspended"
        label="Стадии заказов"
        @update:model-value="selectFilter"
      />
      <div class="orders-page__content" :aria-busy="loading">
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
            expanded
            @confirm="emit('confirm', $event)"
            @reject="emit('reject', $event)"
            @ready="emit('ready', $event)"
            @issue="emit('issue', $event)"
            @toggle-details="emit('toggleDetails', $event)"
          />
          <OperationsScreenState
            v-if="showEmptyQueue"
            title="Заказов нет"
            description="Активные заказы появятся здесь"
          />
          <OrdersQueue
            v-else-if="props.orders.length > 0"
            :orders="props.orders"
            :disabled="props.commandsDisabled"
            :pending-order-id="props.pendingOrderId"
            :expanded-order-id="props.selectedOrderId"
            @confirm="emit('confirm', $event)"
            @reject="emit('reject', $event)"
            @ready="emit('ready', $event)"
            @issue="emit('issue', $event)"
            @toggle-details="emit('toggleDetails', $event)"
          />
        </template>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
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
const mobileScroll = useTemplateRef<globalThis.HTMLElement>("mobileScroll");
const header = useTemplateRef<OperationsPageHeaderHandle>("header");

const loading = computed(() => props.phase === "loading");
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
    ? mobileScroll.value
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
  const card = mobileScroll.value?.querySelector<globalThis.HTMLElement>(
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

function selectFilter(value: string) {
  const option = ORDER_FILTER_OPTIONS.find(
    (candidate) => candidate.id === value,
  );

  if (option) {
    emit("selectFilter", option.id);
  }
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
.orders-page__scroll {
  min-width: 0;
}
.orders-page__content {
  display: grid;
  gap: 16px;
  padding-top: 16px;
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
  .orders-page__scroll {
    flex: 1;
    overflow: auto;
  }
  .orders-page__filters {
    padding-inline: 16px;
  }
  .orders-page__content {
    padding: 16px;
  }
}
</style>
