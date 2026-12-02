import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readOrder, readOrders, sendOrderCommand } from "./orders.api";
import {
  ORDERS_POLL_INTERVAL,
  ORDER_ACTION_MESSAGES,
  ORDER_MESSAGES,
  ORDER_STAGE_VIEWS,
  ORDER_ACTION_ALLOWED_STAGES,
  ORDER_WRITE_ERRORS,
} from "./orders.constants";
import { toOrderRecord } from "./orders.mapper";
import type {
  OrderRecord,
  OrderDto,
  OrderReadOutcome,
  OrdersContext,
  OrdersIntent,
  OrdersQuery,
  OrdersView,
  OrderAction,
  OrderDialog,
  OrderNavigationRequest,
} from "./orders.types";

export const useOrdersStore = defineStore("orders", () => {
  const notice = useOperationNoticeStore();
  const orders = shallowRef<readonly OrderRecord[]>([]);
  const phase = shallowRef<"idle" | "loading" | "ready" | "error">("idle");
  const readError = shallowRef<string | null>(null);
  const readRevision = shallowRef(0);
  const sessionExpired = shallowRef(false);
  const intent = shallowRef<OrdersIntent>({ kind: "invalid" });
  const view = shallowRef<OrdersView>("all");
  const pendingOrderId = shallowRef<string | null>(null);
  const dialog = shallowRef<OrderDialog | null>(null);
  const dialogNeedsRefresh = shallowRef(false);
  const detail = shallowRef<OrderRecord | null>(null);
  const detailMessage = shallowRef<string | null>(null);
  const detailLoading = shallowRef(false);
  const backgroundLoading = shallowRef(false);
  const scrollPosition = shallowRef(0);
  let context: OrdersContext | null = null;
  let active = false;
  let pollingTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  let listReadController: AbortController | null = null;
  let detailReadController: AbortController | null = null;
  let detailRequestOrderId: string | null = null;
  let detailNeedsRefresh = false;
  let commandController: AbortController | null = null;

  const selectedOrderId = computed(() =>
    intent.value.kind === "valid" ? intent.value.orderId : null,
  );

  const selectedOrder = computed(() => {
    const id = selectedOrderId.value;

    return id === null ? null : findOrder(id);
  });

  const query = computed<OrdersQuery | null>(() =>
    intent.value.kind === "valid"
      ? {
          number: intent.value.number,
          stage: intent.value.stage,
          view: view.value,
        }
      : null,
  );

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
      current !== null && !canApplyOrderAction(current.order, current.mode)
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
    detailReadController?.abort();
    listReadController = null;
    detailReadController = null;
    detailRequestOrderId = null;
    detailLoading.value = false;
    backgroundLoading.value = false;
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
    readError.value = null;
    sessionExpired.value = false;
    intent.value = { kind: "invalid" };
    view.value = "all";
    pendingOrderId.value = null;
    clearDialog();
    detail.value = null;
    detailMessage.value = null;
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
          previousIntent.stage !== nextIntent.stage));

    // Внутренний выбор уже загрузил данные до синхронизации адреса.
    if (
      active &&
      !queueChanged &&
      previousIntent.kind === "valid" &&
      nextIntent.kind === "valid" &&
      previousIntent.orderId === nextIntent.orderId
    ) {
      return;
    }

    intent.value = nextIntent;
    active = nextIntent.kind === "valid";

    if (!active) {
      stopPolling();
      stopReads();
      phase.value = "error";
      readError.value = ORDER_MESSAGES.invalidAddress;
      orders.value = [];
      detail.value = null;

      return;
    }

    if (nextIntent.kind === "valid" && nextIntent.stage !== null) {
      view.value = ORDER_STAGE_VIEWS[nextIntent.stage];
    }

    if (queueChanged) {
      stopReads();
      orders.value = [];
      phase.value = "idle";
    }

    if (pollingTimer === null) {
      pollingTimer = globalThis.setInterval(() => {
        void refresh(true).then(() => loadSelectedOrder(true));
      }, ORDERS_POLL_INTERVAL);
    }

    await refresh();
    await loadSelectedOrder();
  }

  function deactivate() {
    active = false;
    stopPolling();
    stopReads();
    restorePhaseAfterReadStopped();
    // Отправленная команда остаётся у хранилища до ответа, даже вне раздела.
  }

  function restorePhaseAfterReadStopped() {
    if (phase.value === "loading") {
      phase.value = orders.value.length > 0 ? "ready" : "idle";
    }
  }

  function invalidateDetail() {
    detailNeedsRefresh = true;

    if (dialog.value !== null) {
      dialogNeedsRefresh.value = true;
    }
  }

  async function refresh(background = false, recoveringDialog = false) {
    const owner = context;
    const selectedQuery = query.value;

    if (!active || owner === null || selectedQuery === null) {
      return;
    }

    // Открытый диалог удерживает снимок заказа: опрос не должен блокировать отправку.
    if (readsPaused.value && !recoveringDialog) {
      return;
    }

    if (listReadController !== null || detailReadController !== null) {
      return;
    }

    const controller = new AbortController();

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
    const interruptedDialog = recoveringDialog ? dialog.value : null;
    const recovered =
      result.kind === "loaded" && interruptedDialog !== null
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

    if (
      result.kind === "loaded" &&
      (recovered === null ||
        recovered.kind === "loaded" ||
        recovered.kind === "not-found")
    ) {
      orders.value = result.orders
        .map(toOrderRecord)
        .sort(
          (left, right) =>
            Date.parse(left.createdAt) - Date.parse(right.createdAt) ||
            left.id.localeCompare(right.id),
        );

      if (
        !background ||
        detailNeedsRefresh ||
        orders.value.some((order) => order.id === selectedOrderId.value)
      ) {
        detail.value = null;
        detailMessage.value = null;
        detailNeedsRefresh = false;
      }

      if (recovered !== null && interruptedDialog !== null) {
        const order =
          recovered.kind === "loaded" ? toOrderRecord(recovered.order) : null;

        dialog.value = {
          ...interruptedDialog,
          order,
        };

        if (interruptedDialog.orderId === selectedOrderId.value) {
          detail.value = order;
          detailMessage.value = order === null ? ORDER_MESSAGES.notFound : null;
        }

        dialogNeedsRefresh.value = !globalThis.navigator.onLine;
      }

      phase.value = "ready";
      readError.value = null;
      readRevision.value += 1;

      return;
    }

    if (result.kind !== "cancelled") {
      invalidateDetail();
      phase.value = "error";
      readError.value = ORDER_MESSAGES.readFailed;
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
    await refresh(false, recoverDialog);
    await loadSelectedOrder();
  }

  function navigationRequest(): OrderNavigationRequest | null {
    if (intent.value.kind !== "valid") {
      return null;
    }

    return {
      number: intent.value.number,
      stage: intent.value.stage,
      orderId: intent.value.orderId,
    };
  }

  async function selectView(nextView: OrdersView) {
    if (intent.value.kind !== "valid" || readsPaused.value) {
      return null;
    }

    stopReads();
    view.value = nextView;
    intent.value = { ...intent.value, stage: null };
    orders.value = [];
    phase.value = "idle";
    await refresh();
    await loadSelectedOrder();

    return navigationRequest();
  }

  async function selectOrder(id: string | null) {
    if (intent.value.kind !== "valid") {
      return null;
    }

    intent.value = { ...intent.value, orderId: id };
    await loadSelectedOrder();

    return navigationRequest();
  }

  async function loadSelectedOrder(background = false) {
    const owner = context;
    const id = selectedOrderId.value;

    if (
      phase.value !== "ready" ||
      listReadController !== null ||
      readsPaused.value ||
      (background && detailMessage.value !== null)
    ) {
      return;
    }

    if (detailReadController !== null && detailRequestOrderId === id) {
      return;
    }

    detailReadController?.abort();
    detailReadController = null;
    detailRequestOrderId = null;
    detailMessage.value = null;
    detailLoading.value = false;

    if (
      owner === null ||
      !active ||
      id === null ||
      orders.value.some((order) => order.id === id)
    ) {
      return;
    }

    const controller = new AbortController();

    detailReadController = controller;
    detailRequestOrderId = id;
    detailLoading.value = true;
    const result = await readOrder(owner.accessToken, id, controller.signal);

    if (
      context !== owner ||
      detailReadController !== controller ||
      selectedOrderId.value !== id
    ) {
      return;
    }

    detailReadController = null;
    detailRequestOrderId = null;
    detailLoading.value = false;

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

    detailMessage.value =
      result.kind === "not-found"
        ? ORDER_MESSAGES.notFound
        : ORDER_MESSAGES.detailFailed;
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

    // Черновик отклонения и подтверждение выдачи используют прочитанный снимок до завершения диалога.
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
    }
  }

  function clearDialog() {
    dialog.value = null;
    dialogNeedsRefresh.value = false;
  }

  function publishOrder(order: OrderRecord) {
    orders.value = orders.value
      .map((row) => (row.id === order.id ? order : row))
      .filter(matchesQuery);

    if (selectedOrderId.value === order.id || detail.value?.id === order.id) {
      detail.value = order;
    }
  }

  function matchesQuery(order: OrderRecord) {
    const current = query.value;

    if (current === null) {
      return false;
    }

    if (current.stage !== null) {
      return order.stage === current.stage;
    }

    return (
      current.view === "all" ||
      (order.rejection === null &&
        ORDER_STAGE_VIEWS[order.stage] === current.view)
    );
  }

  async function perform(id: string, action: OrderAction, reason = "") {
    const owner = context;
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
        (activeDialog.orderId !== id || activeDialog.mode !== action))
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
      // Ошибка оставляет выбранное действие и причину отклонения доступными для ручного повтора.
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

    publishOrder(toOrderRecord(result.order));
    clearDialog();
    notice.show("success", ORDER_ACTION_MESSAGES[action].success, "orders");
    await refresh(phase.value === "ready");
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
    orders: readonly(orders),
    phase: readonly(phase),
    readError: readonly(readError),
    readRevision: readonly(readRevision),
    sessionExpired: readonly(sessionExpired),
    intent: readonly(intent),
    view: readonly(view),
    pendingOrderId: readonly(pendingOrderId),
    dialog: readonly(dialog),
    dialogNeedsRefresh: readonly(dialogNeedsRefresh),
    dialogUnavailable,
    selectedOrder,
    selectedOrderId,
    detailLoading: readonly(detailLoading),
    backgroundLoading: readonly(backgroundLoading),
    detailMessage: readonly(detailMessage),
    commandsDisabled,
    scrollPosition: readonly(scrollPosition),
    activate,
    deactivate,
    reset,
    invalidateDetail,
    refreshManually,
    selectView,
    selectOrder,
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
  accessToken: string,
  signal: AbortSignal,
): Promise<OrderReadOutcome> {
  const order = rows.find((row) => row.id === id);

  return order === undefined
    ? readOrder(accessToken, id, signal)
    : Promise.resolve({ kind: "loaded", order });
}
