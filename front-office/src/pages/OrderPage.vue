<template>
  <section
    class="order-page"
    :aria-labelledby="loading ? undefined : 'order-title'"
    :aria-busy="loading"
  >
    <div
      v-if="loading"
      class="order-page__skeleton"
      role="status"
      aria-label="Загрузка заказа"
    >
      <UiSkeleton class="order-page__skeleton-title" />
      <UiSkeleton class="order-page__skeleton-content" />
      <UiSkeleton class="order-page__skeleton-total" />
    </div>
    <template v-else-if="order">
      <div class="order-page__context-row">
        <ui-icon-btn
          type="button"
          aria-label="Назад"
          @click="router.push('/orders')"
        >
          <ArrowLeft aria-hidden="true" :size="18" :stroke-width="2.5" />
        </ui-icon-btn>
      </div>
      <header class="order-page__header">
        <p class="order-page__number">Заказ №{{ displayedNumber }}</p>
        <h1 id="order-title" ref="orderHeading" tabindex="-1">
          {{ stageLabel }}
        </h1>
      </header>
      <div class="order-page__body">
        <p
          v-if="!issued"
          class="order-page__stage-hint"
          :class="{ 'order-page__stage-hint--warning': rejected }"
        >
          {{ stageHint }}
        </p>
        <p v-if="!terminal" class="order-page__stage-hint">{{ pickupLabel }}</p>
        <p v-if="historicalDateLabel" class="order-page__stage-hint">
          {{ historicalDateLabel }}
        </p>
        <ui-btn
          v-if="refreshFailed"
          class="order-page__state-action"
          :loading="detailRequestPending"
          type="button"
          @click="refreshOrder"
        >
          Повторить
        </ui-btn>
        <ul class="order-page__items" aria-label="Состав заказа">
          <li v-for="item in order.items" :key="itemKey(item)">
            <div class="order-page__item-main">
              <strong>{{ item.productName }}</strong>
              <span
                >{{ item.quantity }} × {{ formatRubles(item.unitTotal) }}</span
              >
              <p v-if="item.portionLabel">{{ item.portionLabel }}</p>
              <p
                v-for="modifier in item.modifiers"
                :key="modifier.modifierOptionId"
              >
                + {{ modifier.modifierName }}
              </p>
            </div>
            <strong
              class="order-page__item-total"
              data-testid="order-item-line-total"
              >{{ formatRubles(item.lineTotal) }}</strong
            >
          </li>
        </ul>
        <p class="order-page__total">
          <span>Итого</span
          ><strong data-testid="order-total">{{
            formatRubles(order.total)
          }}</strong>
        </p>
        <p v-if="!terminal" class="order-page__payment">
          Оплата на кассе при получении
        </p>
      </div>
      <OrderNotificationsSection
        :account-id="sessionStore.currentUser?.id ?? null"
        :eligible="!terminal"
        :return-focus-to="orderHeading"
      />
      <ui-btn
        v-if="issued"
        class="order-page__repeat"
        :loading="pendingOrderId === order.id"
        type="button"
        @click="prepare(order, $event.currentTarget)"
      >
        {{ failedOrderId === order.id ? "Повторить" : "Повторить заказ" }}
      </ui-btn>
    </template>
    <div v-else class="order-page__state">
      <h1 id="order-title">Заказ</h1>
      <p role="status">
        {{
          initialRecoveryAvailable
            ? orderPageMessages.retryHint
            : orderPageMessages.unavailable
        }}
      </p>
      <ui-btn
        v-if="initialRecoveryAvailable"
        class="order-page__state-action"
        :loading="detailRequestPending"
        type="button"
        @click="loadInitialOrder(true)"
      >
        Повторить
      </ui-btn>
      <ui-btn v-else class="order-page__state-action" to="/orders">
        К истории заказов
      </ui-btn>
    </div>
    <OrderRepeatDialog
      v-model="confirmationOpen"
      :return-focus-to="returnFocusTo"
      @confirm="confirm"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { ArrowLeft } from "lucide-vue-next";
import { useRoute, useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { formatRubles } from "@/entities/customer/model/money";
import { orderCardStageHints } from "@/features/orders/OrderCard.constants";
import OrderNotificationsSection from "@/features/orders/OrderNotificationsSection.vue";
import OrderRepeatDialog from "@/features/orders/OrderRepeatDialog.vue";
import { useOrderRepeat } from "@/features/orders/useOrderRepeat";
import {
  formatCustomerOrderNumber,
  formatHistoricalOrderDate,
  formatOrderCreatedAt,
  formatOrderPickupSlot,
  isOrderRejected,
  isOrderTerminal,
} from "@/features/orders/order-status";
import { orderStatusMessages } from "@/features/orders/order-status.constants";
import { ApiError, apiClientKey } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { createOrdersApi } from "@/shared/api/orders.api";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import UiSkeleton from "@/shared/ui/customer/skeleton/UiSkeleton.vue";
import {
  orderPageMessages,
  orderPageStageLabels,
  orderPollingIntervalMs,
} from "./OrderPage.constants";
import type { OrderPageItem, OrderPageOrder } from "./OrderPage.types";

const route = useRoute();
const router = useRouter();
const apiClient = inject(apiClientKey);
const sessionStore = useSessionStore();
const {
  confirmationOpen,
  failedOrderId,
  pendingOrderId,
  returnFocusTo,
  prepare,
  confirm,
  reset: resetRepeat,
} = useOrderRepeat();
const { notify } = useCustomerNotifications();
const order = ref<OrderPageOrder | null>(null);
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
  () => !rejected.value && order.value?.stage === "ISSUED",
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
    : orderPageStageLabels[order.value.stage];
});
const stageHint = computed(() => {
  if (order.value === null) {
    return "";
  }

  if (order.value.rejection != null) {
    return order.value.rejection.reason;
  }

  return orderCardStageHints[order.value.stage];
});

onMounted(() => {
  isMounted = true;
  document.addEventListener("visibilitychange", syncPolling);
  void loadInitialOrder();
});
onUnmounted(() => {
  isMounted = false;
  detailRequestOwner += 1;
  document.removeEventListener("visibilitychange", syncPolling);
  stopPolling();
});
watch(
  () => route.params.id,
  () => {
    resetRepeat();
    void loadInitialOrder();
  },
);

async function loadInitialOrder(retry = false): Promise<void> {
  if (retry && detailRequestPending.value) {
    return;
  }

  stopPolling();
  const owner = beginDetailRequest();

  loading.value = !retry;
  order.value = null;
  initialRecoveryAvailable.value = retry;
  refreshFailed.value = false;
  const orderId = route.params.id;

  if (
    typeof orderId !== "string" ||
    apiClient === undefined ||
    sessionStore.accessToken === null
  ) {
    finishInitialRequest(owner);

    return;
  }

  try {
    const nextOrder = await sessionStore.readProtected(
      (accessToken) =>
        createOrdersApi(apiClient).getOrder(accessToken, orderId),
      () => ownsDetailRequest(owner),
      clearOrderForSessionBoundary,
    );

    if (!ownsDetailRequest(owner)) {
      return;
    }

    order.value = nextOrder;
  } catch (error) {
    if (!ownsDetailRequest(owner)) {
      return;
    }

    if (sessionStore.status !== "authenticated") {
      clearOrderForSessionBoundary();

      return;
    }

    showOrderReadFailure(error, orderPageMessages.loadFailed);
  } finally {
    finishInitialRequest(owner);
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
      () => void refreshOrder(),
      orderPollingIntervalMs,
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

async function refreshOrder(): Promise<void> {
  if (detailRequestPending.value) {
    return;
  }

  const orderId = route.params.id;

  if (
    typeof orderId !== "string" ||
    apiClient === undefined ||
    sessionStore.accessToken === null
  ) {
    return;
  }

  const owner = beginDetailRequest();

  try {
    const nextOrder = await sessionStore.readProtected(
      (accessToken) =>
        createOrdersApi(apiClient).getOrder(accessToken, orderId),
      () => ownsDetailRequest(owner),
      clearOrderForSessionBoundary,
    );

    if (!ownsDetailRequest(owner)) {
      return;
    }

    order.value = nextOrder;
    refreshFailed.value = false;
  } catch (error) {
    if (!ownsDetailRequest(owner)) {
      return;
    }

    if (sessionStore.status !== "authenticated") {
      clearOrderForSessionBoundary();

      return;
    }

    showOrderReadFailure(error, orderPageMessages.refreshFailed);
    stopPolling();
  } finally {
    finishRefreshRequest(owner);
  }
}

function showOrderReadFailure(error: unknown, message: string): void {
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
  notify(getCustomerErrorMessage(error, message));
}

function beginDetailRequest(): number {
  detailRequestOwner += 1;
  detailRequestPending.value = true;

  return detailRequestOwner;
}

function ownsDetailRequest(owner: number): boolean {
  return isMounted && detailRequestOwner === owner;
}

function finishInitialRequest(owner: number): void {
  if (!ownsDetailRequest(owner)) {
    return;
  }

  detailRequestPending.value = false;
  loading.value = false;
  syncPolling();
}

function finishRefreshRequest(owner: number): void {
  if (!ownsDetailRequest(owner)) {
    return;
  }

  detailRequestPending.value = false;
  syncPolling();
}

function itemKey(item: OrderPageItem): string {
  return [
    item.productId,
    item.priceChoiceId ?? "other",
    ...item.modifiers.map((modifier) => modifier.modifierOptionId),
  ].join(":");
}
</script>

<style scoped lang="scss">
.order-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--customer-space-9);
  width: 100%;
  max-width: var(--customer-size-content-detail);
  min-height: 0;
  margin: 0 auto;
  padding: var(--customer-space-13) var(--customer-space-9)
    var(--customer-space-17);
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
  display: grid;
  align-content: start;
  gap: var(--customer-space-9);
  min-height: 0;
  overflow-y: auto;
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
  color: var(--customer-color-text-muted-on-surface);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-semibold);
}
.order-page__item-main p {
  font-size: var(--customer-font-size-xs);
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
  justify-content: space-between;
  margin: 0;
  padding: var(--customer-space-9) var(--customer-space-10);
  color: var(--customer-text-on-surface);
  background: var(--customer-surface);
  border-radius: var(--customer-radius-lg);
  box-shadow: var(--customer-shadow-card);
  font-size: var(--customer-font-size-lg);
}
.order-page__total strong {
  color: var(--customer-color-blue-500);
  font-weight: var(--customer-font-weight-black);
}
.order-page__payment {
  padding: 0 var(--customer-space-10);
  color: var(--customer-color-text-muted-on-brand);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}
.order-page__repeat,
.order-page__notifications-link {
  flex: none;
  align-self: flex-start;
  padding: 0 var(--customer-space-10);
  color: var(--customer-text);
  background: var(--customer-primary);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}
.order-page__notifications-link {
  color: var(--customer-primary);
  background: var(--customer-surface);
  border: 1px solid var(--customer-border-subtle-on-surface);
}
@media (min-width: 1024px) {
  .order-page {
    padding-right: 0;
    padding-left: 0;
  }
}
</style>
