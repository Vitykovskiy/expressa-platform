<template>
  <OrdersHistoryScreen
    v-bind="screenProps"
    @continue-shopping="continueShopping"
    @load-more="loadMore"
    @repeat="repeatOrder"
    @cancel="openCancellation"
  />
  <OrderRepeatDialog
    :model-value="confirmationOpen"
    :return-focus-to="returnFocusTo"
    @confirm="confirm"
    @update:model-value="closeConfirmation"
  />
  <OrderCancelDialog
    :model-value="cancellationOrder !== null"
    :pending="cancellationPending"
    :order-number="cancellationNumber"
    :return-focus-to="resolveCancellationFocus"
    @confirm="cancelOrder"
    @update:model-value="dismissCancellation"
  />
</template>

<script setup lang="ts">
import {
  computed,
  inject,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { activeOrderCountRefreshKey } from "@/features/orders/active-order-count.context";
import OrderCancelDialog from "@/features/orders/OrderCancelDialog.vue";
import OrderRepeatDialog from "@/features/orders/OrderRepeatDialog.vue";
import OrdersHistoryScreen from "@/features/orders/OrdersHistoryScreen.vue";
import type { OrdersHistoryScreenProps } from "@/features/orders/OrdersHistoryScreen.types";
import {
  canCustomerCancelOrder,
  formatCustomerOrderNumber,
  isOrderRejected,
  isOrderTerminal,
} from "@/features/orders/order-status";
import { orderStatusPollingIntervalMs } from "@/features/orders/order-status.constants";
import { useOrderRepeat } from "@/features/orders/useOrderRepeat";
import { apiClientKey } from "@/shared/api/client";
import { createOrdersApi, type CustomerOrder } from "@/shared/api/orders.api";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";

const apiClient = inject(apiClientKey);
const ordersApi =
  apiClient === undefined ? undefined : createOrdersApi(apiClient);
const router = useRouter();
const sessionStore = useSessionStore();
const refreshActiveOrdersCount = inject(activeOrderCountRefreshKey);
const { notify } = useCustomerNotifications();
const {
  confirmationOpen,
  failedOrderId,
  pendingOrderId,
  returnFocusTo,
  prepare,
  confirm,
  closeConfirmation,
} = useOrderRepeat();
const orders = ref<CustomerOrder[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
const activeRefreshPending = ref(false);
const cancellationOrder = shallowRef<CustomerOrder | null>(null);
const cancellationPending = ref(false);
const unconfirmedCancellations = ref(new Set<string>());
const cancellationNumber = ref("");
let cancellationTrigger: HTMLElement | null = null;
let cancellationFallback: HTMLElement | null = null;
let pollingTimer: ReturnType<typeof setInterval> | null = null;
let isMounted = false;
let protectedReadOwner = 0;

const screenProps = computed<OrdersHistoryScreenProps>(() => ({
  customerId: sessionStore.currentUser?.id ?? null,
  hasMore: nextCursor.value !== null,
  loadingMoreDisabled:
    activeRefreshPending.value || cancellationOrder.value !== null,
  loading: loading.value,
  orders: orders.value,
  pendingRepeatId: pendingOrderId.value,
  failedRepeatId: failedOrderId.value,
  unconfirmedCancellations: unconfirmedCancellations.value,
}));

onMounted(() => {
  isMounted = true;
  document.addEventListener("visibilitychange", syncPolling);
  void loadPage();
});

onUnmounted(() => {
  isMounted = false;
  protectedReadOwner += 1;
  document.removeEventListener("visibilitychange", syncPolling);
  stopPolling();
});

watch(
  () => sessionStore.currentUser?.id,
  () => {
    protectedReadOwner += 1;
    loading.value = false;
    activeRefreshPending.value = false;
    cancellationOrder.value = null;
    cancellationPending.value = false;
    cancellationTrigger = null;
    cancellationFallback = null;
    unconfirmedCancellations.value.clear();
    clearHistory();
    if (isMounted) {
      void loadPage();
    }
  },
);

function continueShopping(): void {
  void router.push("/");
}

function loadMore(): void {
  if (nextCursor.value !== null) {
    void loadPage(nextCursor.value);
  }
}

function repeatOrder(orderId: string, trigger?: EventTarget | null): void {
  const source = orders.value.find((order) => order.id === orderId);

  if (source !== undefined) {
    void prepare(source, trigger);
  }
}

function openCancellation(
  orderId: string,
  trigger: HTMLElement,
  fallback: HTMLElement | null,
): void {
  const order = orders.value.find((item) => item.id === orderId);

  if (
    cancellationOrder.value !== null ||
    order === undefined ||
    !canCustomerCancelOrder(order) ||
    unconfirmedCancellations.value.has(orderId)
  ) {
    return;
  }

  // Чтение, начатое до отмены, не должно вернуть карточке прежний статус.
  protectedReadOwner += 1;
  loading.value = false;
  activeRefreshPending.value = false;
  stopPolling();
  cancellationTrigger = trigger;
  cancellationFallback = fallback;
  cancellationNumber.value = formatCustomerOrderNumber(order.number);
  cancellationOrder.value = order;
}

function dismissCancellation(open: boolean): void {
  if (!open && !cancellationPending.value) {
    cancellationOrder.value = null;
    syncPolling();
  }
}

function resolveCancellationFocus(): HTMLElement | null {
  return cancellationTrigger?.isConnected &&
    !cancellationTrigger.matches(":disabled")
    ? cancellationTrigger
    : cancellationFallback;
}

async function cancelOrder(): Promise<void> {
  const order = cancellationOrder.value;

  if (
    order === null ||
    cancellationPending.value ||
    sessionStore.accessToken === null ||
    ordersApi === undefined
  ) {
    return;
  }

  const owner = protectedReadOwner;
  const accountId = sessionStore.currentUser?.id;
  const generation = sessionStore.generation;
  const ownsCancellation = () =>
    ownsProtectedRead(owner, accountId) &&
    sessionStore.ownsProtectedRead(generation, accountId ?? null);
  let submitted = false;

  cancellationPending.value = true;

  try {
    const accessToken = await sessionStore.requireAccessToken();

    if (!ownsCancellation()) {
      return;
    }

    submitted = true;
    const current = await ordersApi
      .cancelOrder(accessToken, order.id)
      .catch(() =>
        ownsCancellation()
          ? sessionStore.readProtected(
              (token) => ordersApi.getOrder(token, order.id),
              ownsCancellation,
            )
          : null,
      );

    if (!ownsCancellation() || current === null) {
      return;
    }

    applyCancellationOrder(current);
    if (!isOrderRejected(current)) {
      notify(
        canCustomerCancelOrder(current)
          ? "Отмена заказа не подтверждена."
          : "Заказ уже приняли. Отменить его нельзя.",
      );
    }
  } catch {
    if (ownsCancellation()) {
      if (submitted) {
        unconfirmedCancellations.value.add(order.id);
      }

      notify("Не удалось проверить статус заказа.");
    }
  } finally {
    if (ownsCancellation()) {
      cancellationPending.value = false;
      if (submitted) {
        dismissCancellation(false);
      }
    }
  }
}

function applyCancellationOrder(updated: CustomerOrder): void {
  orders.value = orders.value.map((order) =>
    order.id === updated.id ? updated : order,
  );
  if (isOrderRejected(updated)) {
    refreshActiveOrdersCount?.();
  }
}

async function loadPage(cursor?: string): Promise<void> {
  if (
    loading.value ||
    activeRefreshPending.value ||
    cancellationOrder.value !== null ||
    ordersApi === undefined ||
    sessionStore.accessToken === null
  ) {
    return;
  }

  const owner = ++protectedReadOwner;
  const accountId = sessionStore.currentUser?.id;
  const ownsRead = () => ownsProtectedRead(owner, accountId);
  const previousOrders = orders.value;

  loading.value = true;

  try {
    const page = await sessionStore.readProtected(
      (accessToken) => ordersApi.listOrders(accessToken, cursor),
      ownsRead,
    );

    if (!ownsRead()) {
      return;
    }

    const knownIds = new Set(previousOrders.map((order) => order.id));

    orders.value = [
      ...previousOrders,
      ...page.orders.filter((order) => !knownIds.has(order.id)),
    ];
    nextCursor.value = page.nextCursor;
  } catch {
    if (ownsRead()) {
      showHistoryError("Не удалось загрузить историю заказов.");
    }
  } finally {
    if (ownsRead()) {
      loading.value = false;
      syncPolling();
    }
  }
}

function syncPolling(): void {
  if (
    document.hidden ||
    cancellationOrder.value !== null ||
    !orders.value.some((order) => !isOrderTerminal(order))
  ) {
    stopPolling();

    return;
  }

  if (pollingTimer === null) {
    pollingTimer = setInterval(
      () => void refreshActiveOrders(),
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

function clearHistory(): void {
  stopPolling();
  orders.value = [];
  nextCursor.value = null;
}

function showHistoryError(message: string): void {
  clearHistory();
  if (sessionStore.status === "authenticated") {
    notify(message);
  }
}

function ownsProtectedRead(
  owner: number,
  accountId: string | undefined,
): boolean {
  return (
    isMounted &&
    protectedReadOwner === owner &&
    sessionStore.currentUser?.id === accountId
  );
}

async function refreshActiveOrders(): Promise<void> {
  if (
    loading.value ||
    activeRefreshPending.value ||
    cancellationOrder.value !== null ||
    ordersApi === undefined ||
    sessionStore.accessToken === null ||
    document.hidden
  ) {
    return;
  }

  const previousOrders = orders.value;
  const previousCursor = nextCursor.value;
  const activeOrders = previousOrders.filter(
    (order) => !isOrderTerminal(order),
  );

  if (activeOrders.length === 0) {
    return;
  }

  const owner = ++protectedReadOwner;
  const accountId = sessionStore.currentUser?.id;
  const ownsRead = () => ownsProtectedRead(owner, accountId);

  activeRefreshPending.value = true;
  try {
    const refreshed = await Promise.all(
      activeOrders.map((order) =>
        sessionStore.readProtected(
          (accessToken) => ordersApi.getOrder(accessToken, order.id),
          ownsRead,
        ),
      ),
    );

    if (!ownsRead()) {
      return;
    }

    const byId = new Map(refreshed.map((order) => [order.id, order]));

    orders.value = previousOrders.map((order) => byId.get(order.id) ?? order);

    for (const order of refreshed) {
      unconfirmedCancellations.value.delete(order.id);
    }

    nextCursor.value = previousCursor;
    syncPolling();
  } catch {
    if (ownsRead() && unconfirmedCancellations.value.size === 0) {
      showHistoryError("Не удалось обновить историю заказов.");
    }
  } finally {
    if (ownsRead()) {
      activeRefreshPending.value = false;
    }
  }
}
</script>
