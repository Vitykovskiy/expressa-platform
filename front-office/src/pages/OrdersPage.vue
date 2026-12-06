<template>
  <OrdersHistoryScreen
    v-bind="screenProps"
    @continue-shopping="continueShopping"
    @load-more="loadMore"
    @repeat="repeatOrder"
  />
  <OrderRepeatDialog
    :model-value="confirmationOpen"
    :return-focus-to="returnFocusTo"
    @confirm="confirm"
    @update:model-value="closeConfirmation"
  />
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import OrderRepeatDialog from "@/features/orders/OrderRepeatDialog.vue";
import OrdersHistoryScreen from "@/features/orders/OrdersHistoryScreen.vue";
import type { OrdersHistoryScreenProps } from "@/features/orders/OrdersHistoryScreen.types";
import { isOrderTerminal } from "@/features/orders/order-status";
import { orderStatusPollingIntervalMs } from "@/features/orders/order-status.constants";
import { useOrderRepeat } from "@/features/orders/useOrderRepeat";
import { apiClientKey } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { createOrdersApi, type CustomerOrder } from "@/shared/api/orders.api";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";

const apiClient = inject(apiClientKey);
const ordersApi =
  apiClient === undefined ? undefined : createOrdersApi(apiClient);
const router = useRouter();
const sessionStore = useSessionStore();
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
let pollingTimer: ReturnType<typeof setInterval> | null = null;
let isMounted = false;
let protectedReadOwner = 0;

const screenProps = computed<OrdersHistoryScreenProps>(() => ({
  hasMore: nextCursor.value !== null,
  loadingMoreDisabled: activeRefreshPending.value,
  loading: loading.value,
  orders: orders.value,
  pendingRepeatId: pendingOrderId.value,
  failedRepeatId: failedOrderId.value,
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

async function loadPage(cursor?: string): Promise<void> {
  if (
    loading.value ||
    activeRefreshPending.value ||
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
      clearHistory,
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
  } catch (error) {
    if (ownsRead()) {
      showHistoryError(error, "Не удалось загрузить историю заказов.");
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

function showHistoryError(error: unknown, message: string): void {
  clearHistory();
  if (sessionStore.status === "authenticated") {
    notify(getCustomerErrorMessage(error, message));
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
          clearHistory,
        ),
      ),
    );

    if (!ownsRead()) {
      return;
    }

    const byId = new Map(refreshed.map((order) => [order.id, order]));

    orders.value = previousOrders.map((order) => byId.get(order.id) ?? order);
    nextCursor.value = previousCursor;
    syncPolling();
  } catch (error) {
    if (ownsRead()) {
      showHistoryError(error, "Не удалось обновить историю заказов.");
    }
  } finally {
    if (ownsRead()) {
      activeRefreshPending.value = false;
    }
  }
}
</script>
