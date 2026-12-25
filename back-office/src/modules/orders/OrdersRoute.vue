<template>
  <OrdersPage
    ref="page"
    :orders="cards"
    :filter="orders.filter"
    :day-total="orders.dayTotal"
    :today="orders.today"
    :selected-date="orders.selectedDate"
    :number-search="orders.numberSearch"
    :phase="pagePhase"
    :foreground-loading="orders.phase === 'idle' || !orders.backgroundLoading"
    :read-failure="readFailure"
    :invalid-address="orders.intent.kind === 'invalid'"
    :dialog-suspended="dialogSuspended"
    :commands-disabled="orders.commandsDisabled"
    :pending-order-id="orders.pendingOrderId"
    :selected-order-id="orders.selectedOrderId"
    :selected-order="selectedCardOutsideQueue"
    @open-customer="(id, trigger) => emit('openCustomer', id, trigger)"
    @select-filter="selectFilter"
    @select-date="orders.selectDate"
    @refresh="orders.refreshManually"
    @return-to-queue="returnToQueue"
    @confirm="confirm"
    @ready="ready"
    @reject="openReject"
    @issue="openIssue"
  >
    <template #details>
      <OperationsSkeleton
        v-if="orders.selectedOrderPending"
        label="Загрузка заказа"
        v-bind="SKELETON_SHAPES.card"
      />
      <OperationsScreenState
        v-else-if="orders.detailFailure === 'not-found'"
        title="Заказ не найден"
        description="Проверьте ссылку или вернитесь к заказам."
        action-label="К заказам"
        announce
        @action="returnToQueue"
      />
      <OperationsScreenState
        v-else-if="orders.detailFailure === 'failed'"
        read-failure="unavailable"
        description="Не удалось загрузить заказ. Попробуйте ещё раз."
        announce
        @action="orders.loadSelectedOrder()"
      />
    </template>
  </OrdersPage>
  <OrderActionDialog
    :mode="dialogMode"
    :reason="orders.dialog?.reason ?? ''"
    :pending="orders.pendingOrderId !== null"
    :commands-disabled="orders.commandsDisabled"
    :action-unavailable="orders.dialogUnavailable"
    @update:reason="orders.updateReason"
    @close="closeDialog"
    @submit="orders.submitDialog"
  />
</template>

<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onMounted,
  onScopeDispose,
  onWatcherCleanup,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { ONLINE_STATUS } from "../../shared/ui/operations/useOperationsReadState.constants";
import { useOrderRemindersStore } from "./order-reminders.store";
import { useOrdersStore } from "./orders.store";
import type { OrderFilter, OrderNavigationRequest } from "./orders.types";
import { readOrdersIntent, ordersLocation } from "./orders-navigation";
import { toOrderCard } from "./components/orders.presenter";
import OrderActionDialog from "./components/OrderActionDialog.vue";
import OperationsScreenState from "../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../shared/ui/operations/OperationsSkeleton.constants";
import { useOperationsReadState } from "../../shared/ui/operations/useOperationsReadState";
import OrdersPage from "./OrdersPage.vue";
import type { OrdersPageHandle } from "./OrdersPage.types";
import type { OrdersRouteProps, OrdersRouteEmits } from "./OrdersRoute.types";

defineOptions({ inheritAttrs: false });

const props = defineProps<OrdersRouteProps>();
const emit = defineEmits<OrdersRouteEmits>();
const orders = useOrdersStore();
const reminders = useOrderRemindersStore();
const online = inject(ONLINE_STATUS);
const route = useRoute();
const router = useRouter();
const page = useTemplateRef<OrdersPageHandle>("page");
const pendingLinkedOrder = shallowRef<string | null>(null);
const needsRestore = shallowRef(true);
let routeActive = true;

watch(
  [() => props.context, () => online?.value !== false],
  ([context, connected], _, onCleanup) => {
    if (connected) {
      onCleanup(reminders.connect(context, () => emit("sessionExpired")));
    }
  },
  { immediate: true },
);

const cards = computed(() =>
  orders.visibleOrders.map((order) =>
    toOrderCard(order, {
      showCreatedDate: orders.numberSearch !== null,
      canOpenCustomer: props.canOpenCustomer,
    }),
  ),
);
const readFailure = useOperationsReadState(
  () => orders.readFailed || orders.dialogNeedsRefresh,
  () => orders.readRevision,
);
const dialogSuspended = computed(
  () => orders.dialogNeedsRefresh && orders.pendingOrderId === null,
);

const pagePhase = computed(() =>
  orders.phase === "idle" ? "loading" : orders.phase,
);

const selectedCardOutsideQueue = computed(() => {
  const selected = orders.selectedOrder;

  if (selected === null) {
    return null;
  }

  if (orders.visibleOrders.some((order) => order.id === selected.id)) {
    return null;
  }

  return toOrderCard(selected, {
    showCreatedDate: true,
    canOpenCustomer: props.canOpenCustomer,
  });
});

const dialogMode = computed(() =>
  orders.intent.kind === "valid" && !dialogSuspended.value
    ? (orders.dialog?.mode ?? null)
    : null,
);

function closeDialog() {
  if (!dialogSuspended.value) {
    orders.closeDialog();
  }
}

async function syncRoute() {
  let superseded = false;

  onWatcherCleanup(() => {
    superseded = true;
  });

  const nextIntent = readOrdersIntent(props.query);
  const addressedOrder =
    nextIntent.kind === "valid" ? nextIntent.orderId : null;

  if (addressedOrder !== orders.selectedOrderId) {
    pendingLinkedOrder.value = addressedOrder;
  }

  await orders.activate(props.context, nextIntent);
  await nextTick();

  if (superseded || !needsRestore.value || page.value === null) {
    return;
  }

  page.value.restoreScroll(orders.scrollPosition);
  needsRestore.value = false;
}

function navigate(request: OrderNavigationRequest | null) {
  if (routeActive && request !== null) {
    // App сообщает ошибку router.onError; команда и выбор не переигрываются.
    void router
      .push(ordersLocation(route.query, route.hash, request))
      .catch(() => undefined);
  }
}

function returnToQueue() {
  navigate({ number: null, stage: null, orderId: null });
}

async function selectFilter(selected: OrderFilter) {
  const selectionContext = props.context;
  const request = await orders.selectFilter(selected);

  // Завершение выбора прежнего сеанса не меняет адрес нового контекста.
  if (props.context === selectionContext) {
    navigate(request);
  }
}

function confirm(id: string) {
  void orders.perform(id, "accept");
}

function ready(id: string) {
  void orders.perform(id, "ready");
}

function openReject(id: string) {
  orders.openDialog(id, "reject");
}

function openIssue(id: string) {
  orders.openDialog(id, "issue");
}

function rememberAndDeactivate() {
  if (page.value !== null) {
    orders.rememberScroll(page.value.captureScroll());
  }

  routeActive = false;
  orders.deactivate();
}

watch(
  [
    () => props.context,
    () => props.query.number,
    () => props.query.stage,
    () => props.query.order,
    () => props.query.attention,
  ],
  syncRoute,
  {
    immediate: true,
  },
);

watch(
  [
    () => orders.filter,
    () => orders.selectedDate,
    () => orders.numberSearch,
    () => (orders.intent.kind === "valid" ? orders.intent.stage : null),
  ],
  () => {
    page.value?.restoreScroll(0);
  },
);

watch(
  [
    pendingLinkedOrder,
    needsRestore,
    () => orders.phase,
    () => orders.selectedOrder,
    () => orders.dialog !== null,
  ],
  ([id, restoring, phase, selected, dialogOpen]) => {
    if (restoring || dialogOpen || id === null || phase !== "ready") {
      return;
    }

    if (selected?.id === id && page.value?.revealOrder(id)) {
      pendingLinkedOrder.value = null;
    }
  },
  { flush: "post" },
);

watch(
  dialogSuspended,
  (suspended) => {
    if (suspended) {
      page.value?.focusHeading();
    }
  },
  { flush: "post" },
);

watch(
  () => orders.sessionExpired,
  (expired) => {
    if (expired && routeActive) {
      emit("sessionExpired");
    }
  },
);

onMounted(async () => {
  await nextTick();

  if (routeActive) {
    page.value?.focusHeading();
  }
});

onScopeDispose(rememberAndDeactivate);
</script>
