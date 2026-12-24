import type { AccessTokenSource } from "../../shared/api/request.types";
import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readOrder, readOrders, sendOrderCommand } from "./orders.api";
import {
  ORDERS_POLL_INTERVAL,
  ORDER_ACTION_MESSAGES,
  ORDER_STAGE_VIEWS,
  ORDER_ACTION_ALLOWED_STAGES,
  ORDER_WRITE_ERRORS,
} from "./orders.constants";
import {
  formatServiceDate,
  ordersForDate,
  filterAndSortOrders,
  matchesOrdersQuery,
} from "./orders-queue";
import { toOrderRecord } from "./orders.mapper";
import { useOrderRemindersStore } from "./order-reminders.store";
import type {
  OrderRecord,
  OrderDto,
  OrderDetailRead,
  OrderReadOutcome,
  OrdersContext,
  OrdersIntent,
  OrdersQuery,
  OrderFilter,
  QueueReadMode,
  OrderAction,
  OrderDialog,
  OrderNavigationRequest,
} from "./orders.types";

export const useOrdersStore = defineStore("orders", () => {
  const notice = useOperationNoticeStore();
  const orders = shallowRef<readonly OrderRecord[]>([]);
  const phase = shallowRef<"idle" | "loading" | "ready" | "error">("idle");
  const readFailed = shallowRef(false);
  const readRevision = shallowRef(0);
  const sessionExpired = shallowRef(false);
  const intent = shallowRef<OrdersIntent>({ kind: "invalid" });
  const filter = shallowRef<OrderFilter>("active");
  let beforeAttention: OrderFilter = "active";
  const today = shallowRef(formatServiceDate(new Date()));
  const historicalDate = shallowRef<string | null>(null);
  const pendingOrderId = shallowRef<string | null>(null);
  const dialog = shallowRef<OrderDialog | null>(null);
  const dialogSelectionChanged = shallowRef(false);
  const dialogNeedsRefresh = shallowRef(false);
  const detail = shallowRef<OrderRecord | null>(null);
  const detailFailure = shallowRef<"failed" | "not-found" | null>(null);
  const backgroundLoading = shallowRef(false);
  const scrollPosition = shallowRef(0);
  let context: OrdersContext | null = null;
  let active = false;
  let pollingTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  let listReadController: AbortController | null = null;
  let detailRead: OrderDetailRead | null = null;
  let detailNeedsRefresh = false;
  let commandController: AbortController | null = null;

  const selectedOrderId = computed(() =>
    intent.value.kind === "valid" ? intent.value.orderId : null,
  );

  const selectedOrder = computed(() => {
    const id = selectedOrderId.value;

    return id === null ? null : findOrder(id);
  });

  const selectedOrderPending = computed(
    () =>
      selectedOrderId.value !== null &&
      selectedOrder.value === null &&
      detailFailure.value === null,
  );

  const reminders = useOrderRemindersStore();
  const view = computed(() =>
    filter.value === "active" ||
    filter.value === "completed" ||
    filter.value === "attention"
      ? "all"
      : filter.value,
  );

  const selectedDate = computed(() => historicalDate.value ?? today.value);
  const query = computed<OrdersQuery | null>(() =>
    intent.value.kind === "valid"
      ? {
          number: intent.value.number,
          date: intent.value.number === null ? selectedDate.value : null,
          stage: intent.value.stage,
          view: view.value,
        }
      : null,
  );

  const numberSearch = computed(() => query.value?.number ?? null);
  const dayOrders = computed(() =>
    ordersForDate(
      orders.value,
      numberSearch.value === null ? selectedDate.value : null,
    ),
  );

  // При фильтре на сервере ответ не содержит общее число заказов дня.
  const dayTotal = computed(() =>
    query.value?.stage === null &&
    view.value === "all" &&
    numberSearch.value === null
      ? dayOrders.value.length
      : null,
  );

  const visibleOrders = computed(() => {
    const rows = filterAndSortOrders(dayOrders.value, filter.value);

    return filter.value === "attention"
      ? rows.filter((row) => reminders.byOrder.has(row.id))
      : rows;
  });

  const commandsDisabled = computed(
    () =>
      phase.value !== "ready" ||
      pendingOrderId.value !== null ||
      dialogNeedsRefresh.value ||
      intent.value.kind === "invalid",
  );

  const dialogUnavailable = computed(() => {
    const current = dialog.value;

    return (
      current !== null &&
      (!canApplyOrderAction(current.order, current.mode) ||
        (dialogSelectionChanged.value && pendingOrderId.value === null))
    );
  });

  const readsPaused = computed(
    () => dialog.value !== null || pendingOrderId.value !== null,
  );

  function stopPolling() {
    if (pollingTimer !== null) {
      globalThis.clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  function stopReads() {
    listReadController?.abort();
    listReadController = null;
    stopDetailRead();
    backgroundLoading.value = false;
  }

  function stopDetailRead() {
    detailRead?.controller.abort();
    detailRead = null;
  }

  function setIntent(nextIntent: OrdersIntent) {
    const nextOrderId = nextIntent.kind === "valid" ? nextIntent.orderId : null;

    if (nextOrderId !== selectedOrderId.value) {
      stopDetailRead();
      detail.value = null;
      detailFailure.value = null;

      if (dialog.value !== null) {
        dialogSelectionChanged.value = true;
      }
    }

    intent.value = nextIntent;
  }

  function reset() {
    active = false;
    context = null;
    stopPolling();
    stopReads();
    commandController?.abort();
    commandController = null;
    orders.value = [];
    phase.value = "idle";
    readFailed.value = false;
    sessionExpired.value = false;
    intent.value = { kind: "invalid" };
    filter.value = "active";
    beforeAttention = "active";
    today.value = formatServiceDate(new Date());
    historicalDate.value = null;
    pendingOrderId.value = null;
    clearDialog();
    detail.value = null;
    detailFailure.value = null;
    detailNeedsRefresh = false;
    scrollPosition.value = 0;
  }

  function expireSession() {
    reset();
    sessionExpired.value = true;
  }

  async function activate(
    nextContext: OrdersContext,
    nextIntent: OrdersIntent,
  ) {
    if (
      context?.identityId !== nextContext.identityId ||
      context.accessToken !== nextContext.accessToken
    ) {
      reset();
      context = nextContext;
    }

    const previousIntent = intent.value;
    const queueChanged =
      previousIntent.kind !== nextIntent.kind ||
      (previousIntent.kind === "valid" &&
        nextIntent.kind === "valid" &&
        (previousIntent.number !== nextIntent.number ||
          previousIntent.stage !== nextIntent.stage ||
          previousIntent.attention !== nextIntent.attention));
    const orderChanged =
      previousIntent.kind === "valid" &&
      nextIntent.kind === "valid" &&
      previousIntent.orderId !== nextIntent.orderId;

    // Внутренний выбор уже загрузил данные до синхронизации адреса.
    if (
      active &&
      !queueChanged &&
      previousIntent.kind === "valid" &&
      nextIntent.kind === "valid" &&
      !orderChanged
    ) {
      return;
    }

    if (queueChanged || orderChanged) {
      setIntent(nextIntent);
    }

    active = nextIntent.kind === "valid";

    if (!active) {
      stopPolling();
      stopReads();
      phase.value = "error";
      readFailed.value = true;
      orders.value = [];
      detail.value = null;

      return;
    }

    if (nextIntent.kind === "valid" && queueChanged) {
      if (nextIntent.attention) {
        beforeAttention =
          filter.value === "attention" ? "active" : filter.value;
        historicalDate.value = null;
        filter.value = "attention";
      } else if (nextIntent.stage !== null) {
        filter.value = ORDER_STAGE_VIEWS[nextIntent.stage];
      } else if (nextIntent.number !== null) {
        filter.value = "all";
      } else {
        filter.value = "active";
      }
    }

    if (queueChanged) {
      stopReads();
      orders.value = [];
      phase.value = "idle";
    }

    if (pollingTimer === null) {
      pollingTimer = globalThis.setInterval(() => {
        void refresh("background").then(() => loadSelectedOrder(true));
      }, ORDERS_POLL_INTERVAL);
    }

    await refresh();
    await loadSelectedOrder();
  }

  function deactivate() {
    active = false;
    stopPolling();
    stopReads();

    if (phase.value === "loading") {
      phase.value = orders.value.length > 0 ? "ready" : "idle";
    }
    // Отправленная команда остаётся у хранилища до ответа, даже вне раздела.
  }

  function invalidateDetail() {
    detailNeedsRefresh = true;

    if (dialog.value !== null) {
      dialogNeedsRefresh.value = true;
    }
  }

  async function refresh(mode: QueueReadMode = "foreground") {
    const owner = context;

    today.value = formatServiceDate(new Date());
    const selectedQuery = query.value;

    if (!active || owner === null || selectedQuery === null) {
      return;
    }

    // Открытый диалог удерживает снимок заказа: опрос не должен блокировать отправку.
    if (readsPaused.value && mode !== "recover-dialog") {
      return;
    }

    if (listReadController !== null || detailRead !== null) {
      return;
    }

    const controller = new AbortController();
    const background = mode === "background";
    const recoveryIntent = intent.value;
    const interruptedDialog = mode === "recover-dialog" ? dialog.value : null;
    const ownsDialogRecovery = () =>
      interruptedDialog !== null &&
      dialog.value === interruptedDialog &&
      intent.value === recoveryIntent &&
      !dialogSelectionChanged.value;

    listReadController = controller;
    backgroundLoading.value = background;

    if (!background || phase.value !== "ready") {
      phase.value = "loading";
    }

    const result = await readOrders(
      owner.accessToken,
      selectedQuery,
      controller.signal,
    );

    // После ухода из раздела или сброса сеанса восстановление диалога не запускает новое чтение.
    if (controller.signal.aborted) {
      return;
    }

    const recovered =
      result.kind === "loaded" &&
      interruptedDialog !== null &&
      ownsDialogRecovery()
        ? await readDialogOrder(
            result.orders,
            interruptedDialog.orderId,
            owner.accessToken,
            controller.signal,
          )
        : null;

    if (context !== owner || listReadController !== controller) {
      return;
    }

    listReadController = null;
    backgroundLoading.value = false;

    if (
      result.kind === "session-expired" ||
      recovered?.kind === "session-expired"
    ) {
      expireSession();

      return;
    }

    const currentRecovery = ownsDialogRecovery() ? recovered : null;

    if (
      result.kind === "loaded" &&
      (currentRecovery === null ||
        currentRecovery.kind === "loaded" ||
        currentRecovery.kind === "not-found")
    ) {
      orders.value = result.orders.map(toOrderRecord);

      if (
        !background ||
        detailNeedsRefresh ||
        orders.value.some((order) => order.id === selectedOrderId.value)
      ) {
        detail.value = null;
        detailFailure.value = null;
        detailNeedsRefresh = false;
      }

      if (currentRecovery !== null && interruptedDialog !== null) {
        const order =
          currentRecovery.kind === "loaded"
            ? toOrderRecord(currentRecovery.order)
            : null;

        dialog.value = {
          ...interruptedDialog,
          order,
        };

        if (interruptedDialog.orderId === selectedOrderId.value) {
          detail.value = order;
          detailFailure.value = order === null ? "not-found" : null;
        }
      }

      // Устаревший черновик можно закрыть после успешного чтения очереди.
      if (
        mode === "recover-dialog" &&
        (currentRecovery !== null || dialogSelectionChanged.value)
      ) {
        dialogNeedsRefresh.value = !globalThis.navigator.onLine;
      }

      phase.value = "ready";
      readFailed.value = false;
      readRevision.value += 1;

      return;
    }

    if (result.kind !== "cancelled") {
      invalidateDetail();
      phase.value = "error";
      readFailed.value = true;
    }
  }

  async function refreshManually() {
    const recoverDialog = dialogNeedsRefresh.value && dialog.value !== null;

    if (
      pendingOrderId.value !== null ||
      (readsPaused.value && !recoverDialog)
    ) {
      return;
    }

    stopReads();

    if (recoverDialog) {
      await refresh("recover-dialog");
    } else {
      // После загрузки очереди фоновое обновление сохраняет показанные карточки.
      await refresh(phase.value === "ready" ? "background" : "foreground");
    }

    await loadSelectedOrder();
  }

  function navigationRequest(): OrderNavigationRequest | null {
    if (intent.value.kind !== "valid") {
      return null;
    }

    return {
      attention: intent.value.attention === true,
      number: intent.value.number,
      stage: intent.value.stage,
      orderId: intent.value.orderId,
    };
  }

  async function selectFilter(nextFilter: OrderFilter) {
    if (intent.value.kind !== "valid" || readsPaused.value) {
      return null;
    }

    const previousView = view.value;
    const previousStage = intent.value.stage;

    if (nextFilter === "attention" && filter.value !== "attention") {
      beforeAttention = filter.value;
    }

    filter.value =
      nextFilter === "attention" && filter.value === "attention"
        ? beforeAttention
        : nextFilter;
    const attention =
      filter.value === "attention" && intent.value.number === null;
    const attentionChanged = attention !== intent.value.attention;

    intent.value = { ...intent.value, attention, stage: null };

    if (previousStage === null && previousView === view.value) {
      return attentionChanged ? navigationRequest() : null;
    }

    stopReads();
    orders.value = [];
    phase.value = "idle";
    await refresh();
    await loadSelectedOrder();

    return navigationRequest();
  }

  async function selectDate(date: string | null) {
    if (
      readsPaused.value ||
      numberSearch.value !== null ||
      (date ?? today.value) === selectedDate.value ||
      (date !== null && date > today.value)
    ) {
      return;
    }

    stopReads();
    historicalDate.value = date === today.value ? null : date;
    orders.value = [];
    phase.value = "idle";
    await refresh();
    await loadSelectedOrder();
  }

  async function loadSelectedOrder(background = false) {
    const owner = context;
    const id = selectedOrderId.value;

    if (
      phase.value !== "ready" ||
      listReadController !== null ||
      readsPaused.value ||
      (background && detailFailure.value !== null)
    ) {
      return;
    }

    if (detailRead?.orderId === id) {
      return;
    }

    stopDetailRead();
    detailFailure.value = null;

    if (
      owner === null ||
      !active ||
      id === null ||
      orders.value.some((order) => order.id === id)
    ) {
      return;
    }

    const read = { orderId: id, controller: new AbortController() };

    detailRead = read;
    const result = await readOrder(
      owner.accessToken,
      id,
      read.controller.signal,
    );

    if (
      context !== owner ||
      detailRead !== read ||
      selectedOrderId.value !== id
    ) {
      return;
    }

    detailRead = null;

    if (result.kind === "session-expired") {
      expireSession();

      return;
    }

    if (result.kind === "loaded") {
      detail.value = toOrderRecord(result.order);

      return;
    }

    if (result.kind === "cancelled") {
      return;
    }

    if (detail.value?.id === id) {
      detail.value = null;
    }

    detailFailure.value = result.kind;
  }

  function findOrder(id: string) {
    return (
      orders.value.find((order) => order.id === id) ??
      (detail.value?.id === id ? detail.value : null)
    );
  }

  function openDialog(id: string, mode: "reject" | "issue") {
    const order = findOrder(id);

    if (
      commandsDisabled.value ||
      dialog.value !== null ||
      !canApplyOrderAction(order, mode)
    ) {
      return;
    }

    // Черновик отмены и подтверждение выдачи используют прочитанный снимок до завершения диалога.
    stopReads();
    dialog.value = { orderId: id, mode, reason: "", order };
  }

  function updateReason(reason: string) {
    if (dialog.value?.mode === "reject" && pendingOrderId.value === null) {
      dialog.value = { ...dialog.value, reason };
    }
  }

  function closeDialog() {
    if (dialog.value === null || pendingOrderId.value !== null) {
      return;
    }

    clearDialog();

    if (phase.value === "idle") {
      void refresh().then(() => loadSelectedOrder());
    } else if (selectedOrderPending.value) {
      void loadSelectedOrder();
    }
  }

  function clearDialog() {
    dialog.value = null;
    dialogSelectionChanged.value = false;
    dialogNeedsRefresh.value = false;
  }

  function publishOrder(order: OrderRecord, commandIntent: OrdersIntent) {
    orders.value = orders.value
      .map((row) => (row.id === order.id ? order : row))
      .filter((row) => matchesOrdersQuery(row, query.value));

    if (intent.value === commandIntent && selectedOrderId.value === order.id) {
      detail.value = order;
    }
  }

  async function perform(id: string, action: OrderAction, reason = "") {
    const owner = context;
    const commandIntent = intent.value;
    const activeDialog = dialog.value;
    const order = activeDialog === null ? findOrder(id) : activeDialog.order;

    if (
      owner === null ||
      !active ||
      commandsDisabled.value ||
      !canApplyOrderAction(order, action)
    ) {
      return;
    }

    if (action === "reject" && reason.trim().length === 0) {
      return;
    }

    const needsConfirmation = action === "issue" || action === "reject";

    if (
      needsConfirmation !== (activeDialog !== null) ||
      (activeDialog !== null &&
        (activeDialog.orderId !== id ||
          activeDialog.mode !== action ||
          dialogSelectionChanged.value))
    ) {
      return;
    }

    stopReads();
    const controller = new AbortController();

    commandController = controller;
    pendingOrderId.value = id;
    notice.clear("orders");

    const result = await sendOrderCommand(
      owner.accessToken,
      order,
      action,
      reason,
      controller.signal,
    );

    if (context !== owner || commandController !== controller) {
      return;
    }

    commandController = null;

    if (result.kind === "session-expired") {
      expireSession();

      return;
    }

    pendingOrderId.value = null;

    if (result.kind !== "confirmed") {
      // Ошибка оставляет выбранное действие и причину отмены доступными для ручного повтора.
      const error =
        result.kind === "conflict" || result.kind === "not-found"
          ? ORDER_WRITE_ERRORS[result.kind]
          : ORDER_ACTION_MESSAGES[action].error;

      notice.show("error", error, "orders");

      if (phase.value === "idle") {
        await refresh();
        await loadSelectedOrder();
      }

      return;
    }

    reminders.orderChanged(id);
    publishOrder(toOrderRecord(result.order), commandIntent);
    clearDialog();
    notice.show("success", ORDER_ACTION_MESSAGES[action].success, "orders");
    await refresh(phase.value === "ready" ? "background" : "foreground");
    await loadSelectedOrder();
  }

  async function submitDialog() {
    const target = dialog.value;

    if (target !== null) {
      await perform(target.orderId, target.mode, target.reason);
    }
  }

  function rememberScroll(position: number) {
    scrollPosition.value = position;
  }

  onScopeDispose(reset);

  return {
    visibleOrders,
    numberSearch,
    today: readonly(today),
    selectedDate,
    phase: readonly(phase),
    readFailed: readonly(readFailed),
    readRevision: readonly(readRevision),
    sessionExpired: readonly(sessionExpired),
    intent: readonly(intent),
    filter: readonly(filter),
    dayTotal,
    pendingOrderId: readonly(pendingOrderId),
    dialog: readonly(dialog),
    dialogNeedsRefresh: readonly(dialogNeedsRefresh),
    dialogUnavailable,
    selectedOrder,
    selectedOrderId,
    selectedOrderPending,
    backgroundLoading: readonly(backgroundLoading),
    detailFailure: readonly(detailFailure),
    commandsDisabled,
    scrollPosition: readonly(scrollPosition),
    activate,
    deactivate,
    reset,
    invalidateDetail,
    refreshManually,
    selectFilter,
    selectDate,
    loadSelectedOrder,
    openDialog,
    updateReason,
    closeDialog,
    perform,
    submitDialog,
    rememberScroll,
  };
});

function canApplyOrderAction(
  order: OrderRecord | null,
  action: OrderAction,
): order is OrderRecord {
  return (
    order !== null &&
    order.rejection === null &&
    ORDER_ACTION_ALLOWED_STAGES[action].includes(order.stage)
  );
}

function readDialogOrder(
  rows: readonly OrderDto[],
  id: string,
  accessToken: AccessTokenSource,
  signal: AbortSignal,
): Promise<OrderReadOutcome> {
  const order = rows.find((row) => row.id === id);

  return order === undefined
    ? readOrder(accessToken, id, signal)
    : Promise.resolve({ kind: "loaded", order });
}
