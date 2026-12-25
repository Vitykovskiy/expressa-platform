<template>
  <section
    class="order-page"
    :aria-labelledby="loading ? undefined : 'order-title'"
    :aria-busy="loading"
  >
    <div
      v-if="loading"
      class="order-page__skeleton order-page__column"
      role="status"
      aria-label="Загрузка заказа"
    >
      <UiSkeleton class="order-page__skeleton-title" />
      <UiSkeleton class="order-page__skeleton-content" />
      <UiSkeleton class="order-page__skeleton-total" />
    </div>
    <template v-else-if="order">
      <div class="order-page__context-row order-page__column">
        <ui-icon-btn
          type="button"
          aria-label="Назад"
          @click="router.push('/orders')"
        >
          <ArrowLeft aria-hidden="true" :size="18" :stroke-width="2.5" />
        </ui-icon-btn>
      </div>
      <header class="order-page__header order-page__column">
        <p class="order-page__number">Заказ №{{ displayedNumber }}</p>
        <h1 id="order-title" ref="orderHeading" tabindex="-1">
          {{ stageLabel }}
        </h1>
      </header>
      <div
        class="order-page__body"
        role="region"
        aria-label="Детали заказа"
        tabindex="0"
      >
        <div class="order-page__body-content order-page__column">
          <p
            v-if="!issued"
            class="order-page__stage-hint"
            :class="{ 'order-page__stage-hint--warning': rejected }"
          >
            {{ stageHint }}
          </p>
          <p v-if="!terminal" class="order-page__stage-hint">
            {{ pickupLabel }}
          </p>
          <p v-if="historicalDateLabel" class="order-page__stage-hint">
            {{ historicalDateLabel }}
          </p>
          <ui-btn
            v-if="refreshFailed"
            class="order-page__state-action"
            :loading="detailRequestPending"
            type="button"
            @click="loadOrder('refresh')"
          >
            Повторить
          </ui-btn>
          <div v-if="order.comment" class="order-page__comment">
            <strong>Комментарий к заказу</strong>
            <p>{{ order.comment }}</p>
          </div>
          <ul class="order-page__items" aria-label="Состав заказа">
            <li v-for="item in order.items" :key="orderItemKey(item)">
              <div class="order-page__item-main">
                <strong>{{ item.productName }}</strong>
                <span
                  >{{ item.quantity }} ×
                  {{ formatRubles(item.unitTotal) }}</span
                >
                <p v-if="item.portionLabel || item.modifiers.length">
                  {{
                    [
                      item.portionLabel,
                      ...item.modifiers.map(
                        (modifier) => modifier.modifierName,
                      ),
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  }}
                </p>
              </div>
              <strong
                class="order-page__item-total"
                data-testid="order-item-line-total"
                >{{ formatRubles(item.lineTotal) }}</strong
              >
            </li>
          </ul>
        </div>
      </div>
      <footer class="order-page__footer order-page__column">
        <OrderNotificationsSection
          :account-id="sessionStore.currentUser?.id ?? null"
          :eligible="!terminal"
          :return-focus-to="orderHeading"
        />
        <p class="order-page__total">
          <span
            >Итого<span v-if="!terminal" class="order-page__payment">
              · Оплата на кассе</span
            ></span
          >
          <strong data-testid="order-total">{{
            formatRubles(order.total)
          }}</strong>
        </p>
        <ui-btn
          v-if="issued"
          class="order-page__repeat"
          :loading="pendingOrderId === order.id"
          type="button"
          @click="prepare(order, $event.currentTarget)"
        >
          {{ failedOrderId === order.id ? "Повторить" : "Повторить заказ" }}
        </ui-btn>
      </footer>
    </template>
    <div v-else class="order-page__state order-page__column">
      <h1 id="order-title">Заказ</h1>
      <UiReadError
        v-if="initialRecoveryAvailable"
        :message="orderPageMessages.loadFailed"
        :loading="detailRequestPending"
        @refresh="loadOrder('retry')"
      />
      <template v-else>
        <p role="status">{{ orderPageMessages.unavailable }}</p>
        <ui-btn class="order-page__state-action" to="/orders">
          К истории заказов
        </ui-btn>
      </template>
    </div>
    <OrderRepeatDialog
      :model-value="confirmationOpen"
      :return-focus-to="returnFocusTo"
      @confirm="confirm"
      @update:model-value="closeConfirmation"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { ArrowLeft } from "lucide-vue-next";
import { useRoute, useRouter } from "vue-router";

import { useUpdateBlocker } from "@/shared/useUpdateBlocker";
import { useSessionStore } from "@/entities/customer/model/session.store";
import { formatRubles } from "@/entities/customer/model/money";
import { orderItemKey } from "@/features/orders/order-item-key";
import OrderNotificationsSection from "@/features/orders/OrderNotificationsSection.vue";
import OrderRepeatDialog from "@/features/orders/OrderRepeatDialog.vue";
import { useOrderRepeat } from "@/features/orders/useOrderRepeat";
import {
  formatCustomerOrderNumber,
  formatHistoricalOrderDate,
  formatOrderCreatedAt,
  formatOrderPickupSlot,
  isOrderIssued,
  isOrderRejected,
  isOrderTerminal,
} from "@/features/orders/order-status";
import {
  orderStageHints,
  orderStageLabels,
  orderStatusMessages,
  orderStatusPollingIntervalMs,
} from "@/features/orders/order-status.constants";
import { ApiError, apiClientKey } from "@/shared/api/client";
import { createOrdersApi, type CustomerOrder } from "@/shared/api/orders.api";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import UiReadError from "@/shared/ui/customer/read-error/UiReadError.vue";
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import { orderPageMessages } from "./OrderPage.constants";
import type { OrderReadMode } from "./OrderPage.types";

const route = useRoute();
const router = useRouter();
const apiClient = inject(apiClientKey);
const ordersApi =
  apiClient === undefined ? undefined : createOrdersApi(apiClient);
const sessionStore = useSessionStore();
const {
  confirmationOpen,
  failedOrderId,
  pendingOrderId,
  returnFocusTo,
  prepare,
  confirm,
  closeConfirmation,
} = useOrderRepeat();

useUpdateBlocker(() => confirmationOpen.value || pendingOrderId.value !== null);
const { notifyError } = useCustomerNotifications();
const order = ref<CustomerOrder | null>(null);
const loading = ref(true);
const refreshFailed = ref(false);
const detailRequestPending = ref(false);
const initialRecoveryAvailable = ref(false);
const orderHeading = ref<HTMLElement | null>(null);
let pollingTimer: ReturnType<typeof setInterval> | null = null;
let detailRequestOwner = 0;
let isMounted = false;
const rejected = computed(
  () => order.value !== null && isOrderRejected(order.value),
);
const terminal = computed(
  () => order.value !== null && isOrderTerminal(order.value),
);
const issued = computed(
  () => order.value !== null && isOrderIssued(order.value),
);
const pickupLabel = computed(() =>
  formatOrderPickupSlot(order.value?.pickupSlot),
);
const displayedNumber = computed(() =>
  order.value === null ? "" : formatCustomerOrderNumber(order.value.number),
);
const historicalDateLabel = computed(() => {
  if (order.value === null) {
    return null;
  }

  const { createdAt } = order.value;

  return issued.value
    ? `Создан ${formatOrderCreatedAt(createdAt)}`
    : formatHistoricalOrderDate(createdAt, new Date());
});
const stageLabel = computed(() => {
  if (order.value === null) {
    return "";
  }

  return rejected.value
    ? orderStatusMessages.rejected
    : orderStageLabels[order.value.stage];
});
const stageHint = computed(() => {
  if (order.value === null) {
    return "";
  }

  if (order.value.rejection != null) {
    return order.value.rejection.reason;
  }

  return orderStageHints[order.value.stage];
});

onMounted(() => {
  isMounted = true;
  document.addEventListener("visibilitychange", syncPolling);
  void loadOrder("initial");
});
onUnmounted(() => {
  isMounted = false;
  detailRequestOwner += 1;
  document.removeEventListener("visibilitychange", syncPolling);
  stopPolling();
});
watch([() => route.params.id, () => sessionStore.currentUser?.id], () => {
  if (isMounted) {
    void loadOrder("initial");
  }
});

async function loadOrder(mode: OrderReadMode): Promise<void> {
  if (mode !== "initial" && detailRequestPending.value) {
    return;
  }

  const refreshing = mode === "refresh";
  const orderId = route.params.id;
  const canRead =
    typeof orderId === "string" &&
    ordersApi !== undefined &&
    sessionStore.accessToken !== null;

  if (refreshing && !canRead) {
    return;
  }

  const owner = ++detailRequestOwner;
  const accountId = sessionStore.currentUser?.id;
  const ownsRead = () =>
    isMounted &&
    detailRequestOwner === owner &&
    route.params.id === orderId &&
    sessionStore.currentUser?.id === accountId;

  detailRequestPending.value = true;
  if (!refreshing) {
    stopPolling();
    loading.value = mode === "initial";
    order.value = null;
    initialRecoveryAvailable.value = mode === "retry";
    refreshFailed.value = false;
  }

  try {
    if (!canRead) {
      return;
    }

    const nextOrder = await sessionStore.readProtected(
      (accessToken) => ordersApi.getOrder(accessToken, orderId),
      ownsRead,
    );

    if (!ownsRead()) {
      return;
    }

    order.value = nextOrder;
    refreshFailed.value = false;
  } catch (error) {
    if (!ownsRead()) {
      return;
    }

    if (sessionStore.status !== "authenticated") {
      clearOrderForSessionBoundary();

      return;
    }

    showOrderReadFailure(error);
  } finally {
    if (ownsRead()) {
      detailRequestPending.value = false;
      if (!refreshing) {
        loading.value = false;
      }

      syncPolling();
    }
  }
}

function syncPolling(): void {
  if (
    document.hidden ||
    detailRequestPending.value ||
    refreshFailed.value ||
    order.value === null ||
    terminal.value
  ) {
    return stopPolling();
  }

  if (pollingTimer === null) {
    pollingTimer = setInterval(
      () => void loadOrder("refresh"),
      orderStatusPollingIntervalMs,
    );
  }
}

function stopPolling(): void {
  if (pollingTimer !== null) {
    clearInterval(pollingTimer);
  }

  pollingTimer = null;
}

function clearOrderForSessionBoundary(): void {
  stopPolling();
  order.value = null;
  refreshFailed.value = false;
  initialRecoveryAvailable.value = true;
}

function showOrderReadFailure(error: unknown): void {
  if (
    error instanceof ApiError &&
    (error.code === "ORDER_NOT_FOUND" ||
      error.status === 404 ||
      (error.status === 400 && error.code === "VALIDATION_ERROR"))
  ) {
    order.value = null;
    initialRecoveryAvailable.value = false;
    refreshFailed.value = false;

    return;
  }

  initialRecoveryAvailable.value = order.value === null;
  refreshFailed.value = order.value !== null;
  if (refreshFailed.value) {
    notifyError(orderPageMessages.refreshFailed);
  }
}
</script>

<style scoped lang="scss">
.order-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-9);
  width: 100%;
  min-height: 0;
  padding-block: var(--customer-space-9)
    max(var(--customer-space-9), env(safe-area-inset-bottom));
}
.order-page__column {
  width: 100%;
  max-width: 55rem; /* Как в истории заказов. */
  margin-inline: auto;
  padding-inline: var(--customer-space-9);
}
.order-page__header {
  display: grid;
  flex: none;
  gap: var(--customer-space-4);
}
.order-page__context-row {
  display: flex;
  flex: none;
  justify-content: flex-start;
}
.order-page__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.order-page__body:focus-visible {
  outline: 2px solid var(--customer-focus-ring);
  outline-offset: -2px;
}
.order-page__body-content {
  display: grid;
  gap: var(--customer-space-9);
}
.order-page__footer {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: var(--customer-space-5);
}
.order-page__header h1,
.order-page__number,
.order-page__stage-hint,
.order-page__payment {
  margin: 0;
}
.order-page__header h1,
.order-page__state h1 {
  font-size: var(--customer-font-size-page-heading);
  font-weight: var(--customer-font-weight-page-heading);
  letter-spacing: var(--customer-letter-spacing-tight);
  line-height: var(--customer-line-height-page-heading);
}
.order-page__number {
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-xs);
  font-weight: var(--customer-font-weight-bold);
  letter-spacing: var(--customer-letter-spacing-overline);
  text-transform: uppercase;
}
.order-page__stage-hint {
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-semibold);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.order-page__state {
  display: grid;
  flex: 0 1 15rem;
  gap: var(--customer-space-7);
  min-height: 0;
  align-content: safe center;
  justify-items: center;
  overflow-y: auto;
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-bold);
  text-align: center;
}
.order-page__state p {
  margin: 0;
}
.order-page__state-action {
  justify-self: center;
  padding-inline: var(--customer-space-10);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  font-weight: var(--customer-font-weight-bold);
}
.order-page__stage-hint--warning {
  width: fit-content;
  padding: var(--customer-space-5) var(--customer-space-7);
  color: var(--customer-text-on-surface);
  background: var(--customer-color-warning-surface);
  border-radius: var(--customer-radius-sm);
}
.order-page__skeleton {
  display: grid;
  gap: var(--customer-space-9);
  min-height: 0;
  overflow-y: auto;
}
.order-page__skeleton-title {
  --customer-skeleton-height: 3rem;
  width: min(12rem, 55%);
}
.order-page__skeleton-content {
  --customer-skeleton-height: 9rem;
}
.order-page__skeleton-total {
  --customer-skeleton-height: 3rem;
}
.order-page__comment {
  font-size: var(--customer-font-size-body);
  overflow-wrap: anywhere;
  padding: var(--customer-space-8);
  background: var(--customer-surface-note);
  border-radius: var(--customer-radius-md);
}
.order-page__comment p {
  white-space: pre-wrap;
  margin: var(--customer-space-3) 0 0;
}
.order-page__items {
  display: grid;
  gap: var(--customer-space-6);
  padding: 0;
  margin: 0;
  list-style: none;
}
.order-page__items li {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--customer-space-9);
  padding: var(--customer-space-9) var(--customer-space-10);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-lg);
  box-shadow: var(--customer-shadow-card);
}
.order-page__item-main {
  display: grid;
  min-width: 0;
  gap: var(--customer-space-3);
}
.order-page__item-main strong {
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
}
.order-page__item-main span,
.order-page__item-main p {
  margin: 0;
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-semibold);
  overflow-wrap: anywhere;
}
.order-page__item-total {
  flex: 0 0 auto;
  color: var(--customer-color-blue-500);
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-black);
  white-space: nowrap;
}
.order-page__total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--customer-space-5);
  margin: 0;
  min-height: 44px;
  padding: var(--customer-space-5) var(--customer-space-8);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-lg);
  font-weight: var(--customer-font-weight-bold);
}
.order-page__total strong {
  flex: none;
  color: var(--customer-color-blue-500);
  font-weight: var(--customer-font-weight-black);
  white-space: nowrap;
}
.order-page__payment {
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-semibold);
}
.order-page__repeat {
  flex: none;
  align-self: flex-start;
  padding: 0 var(--customer-space-10);
  color: var(--customer-text);
  background: var(--customer-color-action-primary);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}
@media (min-width: 1024px) {
  .order-page__column {
    padding-inline: 0;
  }
}
@media (max-height: 56rem) {
  .order-page {
    gap: var(--customer-space-7);
    padding-block: var(--customer-space-5)
      max(var(--customer-space-9), env(safe-area-inset-bottom));
  }
  .order-page__body-content {
    gap: var(--customer-space-7);
  }
}
</style>
