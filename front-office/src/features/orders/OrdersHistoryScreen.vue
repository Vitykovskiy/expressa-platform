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
      <div
        v-else-if="props.orders.length === 0"
        class="orders-history__empty"
        role="status"
      >
        <div class="orders-history__empty-icon" aria-hidden="true">
          <History class="orders-history__empty-icon-glyph" />
        </div>
        <p class="orders-history__empty-message">История заказов пуста</p>
        <ui-btn
          class="orders-history__empty-action"
          color="surface"
          size="large"
          @click="emit('continueShopping')"
        >
          Перейти в меню
        </ui-btn>
      </div>
      <template v-else>
        <ul class="orders-history__grid" aria-label="История заказов">
          <li v-for="order in props.orders" :key="order.id">
            <OrderCard
              :order="order"
              :stage-label="orderCardStageLabels[order.stage]"
              :repeat-pending="props.pendingRepeatId === order.id"
              :repeat-disabled="props.pendingRepeatId !== null"
              :repeat-failed="props.failedRepeatId === order.id"
              @repeat="(orderId, trigger) => emit('repeat', orderId, trigger)"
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
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import OrderCard from "./OrderCard.vue";
import { orderCardStageLabels } from "./OrderCard.constants";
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
  flex-direction: column;
  width: 100%;
  max-width: 55rem; /* Ширина 880px из принятого макета; отдельного токена нет. */
  height: calc(100dvh - var(--customer-size-shell-header));
  min-height: 0;
  color: var(--customer-text);
}
.orders-history__header {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--customer-space-9);
  padding: var(--customer-space-13) var(--customer-space-9)
    var(--customer-space-9);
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
.orders-history__empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--customer-space-11);
  min-width: 0;
  padding: var(--customer-space-18) var(--customer-space-9);
  text-align: center;
}
.orders-history__empty-icon {
  display: grid;
  width: calc(var(--customer-font-size-7xl) + var(--customer-space-11) * 2);
  height: calc(var(--customer-font-size-7xl) + var(--customer-space-11) * 2);
  padding: var(--customer-space-11);
  place-items: center;
  border-radius: var(--customer-radius-round);
  background: var(--customer-color-surface-subtle);
}
.orders-history__empty-icon-glyph {
  width: var(--customer-font-size-7xl);
  height: var(--customer-font-size-7xl);
  color: var(--customer-color-text-on-brand);
}
.orders-history__empty-message {
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--customer-color-text-muted-on-brand);
  font-weight: var(--customer-font-weight-bold);
}
.orders-history__empty-action {
  padding: var(--customer-space-7) var(--customer-space-15);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: 1.5;
}
.orders-history__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--customer-space-6);
  padding: 0;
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
@media (max-width: 1023px) {
  .orders-history__grid {
    padding: 0 var(--customer-space-9) var(--customer-space-17);
  }
}
@media (min-width: 1024px) {
  .orders-history {
    height: calc(100dvh - var(--customer-space-9));
  }
  .orders-history__header {
    padding-right: 0;
    padding-left: 0;
  }
  .orders-history__grid {
    grid-template-columns: minmax(0, 1fr);
    padding-bottom: var(--customer-space-17);
  }
}
</style>
