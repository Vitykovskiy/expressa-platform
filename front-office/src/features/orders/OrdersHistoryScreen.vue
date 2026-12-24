<template>
  <section
    class="orders-history"
    aria-labelledby="orders-history-title"
    :aria-busy="props.loading"
  >
    <header class="orders-history__header">
      <h1 id="orders-history-title">История</h1>
    </header>
    <div
      class="orders-history__body"
      role="region"
      aria-label="Список заказов"
      :tabindex="props.orders.length > 0 ? 0 : undefined"
    >
      <ul
        v-if="props.loading && props.orders.length === 0"
        class="orders-history__grid"
        aria-label="Загрузка истории заказов"
      >
        <li v-for="index in 3" :key="index">
          <UiSkeleton class="orders-history__skeleton" />
        </li>
      </ul>
      <UiReadError
        v-else-if="props.initialLoadFailed"
        class="orders-history__error"
        message="Не удалось загрузить историю заказов"
        @refresh="emit('refresh')"
      />
      <UiEmptyState
        v-else-if="props.orders.length === 0"
        class="orders-history__empty"
        message="История заказов пуста"
        @continue-shopping="emit('continueShopping')"
      >
        <template #icon><History /></template>
      </UiEmptyState>
      <template v-else>
        <ul class="orders-history__grid" aria-label="История заказов">
          <li v-for="order in props.orders" :key="order.id">
            <OrderCard
              :order="order"
              :customer-id="props.customerId"
              :stage-label="orderStageLabels[order.stage]"
              :cancel-disabled="props.unconfirmedCancellations?.has(order.id)"
              :repeat-pending="props.pendingRepeatId === order.id"
              :repeat-disabled="props.pendingRepeatId !== null"
              :repeat-failed="props.failedRepeatId === order.id"
              @repeat="(orderId, trigger) => emit('repeat', orderId, trigger)"
              @cancel="(...args) => emit('cancel', ...args)"
            />
          </li>
        </ul>
        <ui-btn
          v-if="props.hasMore"
          class="orders-history__load-more"
          :disabled="props.loadingMoreDisabled"
          type="button"
          :loading="props.loading"
          @click="emit('loadMore')"
          >Показать ещё</ui-btn
        >
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { History } from "lucide-vue-next";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiEmptyState from "@/shared/ui/customer/empty-state/UiEmptyState.vue";
import UiReadError from "@/shared/ui/customer/read-error/UiReadError.vue";
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import OrderCard from "./OrderCard.vue";
import { orderStageLabels } from "./order-status.constants";
import type {
  OrdersHistoryScreenEmits,
  OrdersHistoryScreenProps,
} from "./OrdersHistoryScreen.types";

const props = defineProps<OrdersHistoryScreenProps>();
const emit = defineEmits<OrdersHistoryScreenEmits>();
</script>

<style scoped lang="scss">
.orders-history {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: calc(100% - 2 * var(--customer-space-9));
  max-width: 32rem;
  margin-inline: auto;
  min-height: 0;
  color: var(--customer-text);
}
.orders-history__header {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--customer-space-9);
  padding-block: var(--customer-space-13) var(--customer-space-14);
}
.orders-history__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
}
.orders-history__body:focus-visible {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: -2px;
}
.orders-history__error {
  flex: 1;
}
.orders-history__empty {
  margin-block-end: max(var(--customer-space-9), env(safe-area-inset-bottom));
}
.orders-history h1 {
  margin: 0;
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
}
.orders-history__skeleton {
  --customer-skeleton-height: 6.5rem;
  border-radius: var(--customer-radius-xl);
}
.orders-history__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--customer-space-6);
  padding: 0 0 var(--customer-space-17);
  margin: 0;
  list-style: none;
}
.orders-history__grid > li {
  min-width: 0;
}
.orders-history__load-more {
  align-self: center;
  flex-shrink: 0;
  margin: var(--customer-space-9) var(--customer-space-9)
    var(--customer-space-17);
  padding: 0 var(--customer-space-11);
  color: var(--customer-text);
  background: var(--customer-surface-muted);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}
@media (min-width: 1024px) {
  .orders-history__header {
    padding-block-end: calc(var(--customer-space-13) + var(--customer-space-4));
  }
}
@media (max-height: 32rem) {
  .orders-history:has(.orders-history__empty) .orders-history__header {
    padding-block: var(--customer-space-7);
  }
}
</style>
