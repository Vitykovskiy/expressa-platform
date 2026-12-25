import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import { readReminders } from "./order-reminders.api";
import type { OrderReminder } from "./order-reminders.types";
import type { OrdersContext } from "./orders.types";
import { ORDERS_POLL_INTERVAL } from "./orders.constants";

export const useOrderRemindersStore = defineStore("order-reminders", () => {
  const current = shallowRef<readonly OrderReminder[]>([]);
  const byOrder = computed(
    () => new Map(current.value.map((item) => [item.orderId, item])),
  );
  let requestRefresh: (() => void) | undefined;
  let controller: AbortController | null = null;
  let timer: number | undefined;

  function orderChanged(id: string) {
    current.value = current.value.filter((item) => item.orderId !== id);
    requestRefresh?.();
  }

  function stop() {
    globalThis.clearTimeout(timer);
    controller?.abort();
    controller = null;
    current.value = [];
  }

  function connect(context: OrdersContext, expired: () => void) {
    stop();

    async function refresh() {
      if (globalThis.document.visibilityState !== "visible") {
        stop();

        return;
      }

      globalThis.clearTimeout(timer);
      controller?.abort();
      const request = new globalThis.AbortController();

      controller = request;
      const result = await readReminders(context, request.signal);

      if (request.signal.aborted) {
        return;
      }

      if (result === "expired") {
        stop();
        expired();

        return;
      }

      if (result) {
        current.value = result;
      }

      timer = globalThis.setTimeout(() => void refresh(), ORDERS_POLL_INTERVAL);
    }

    function onVisibility() {
      void refresh();
    }

    requestRefresh = onVisibility;
    globalThis.document.addEventListener("visibilitychange", onVisibility);
    void refresh();

    return () => {
      requestRefresh = undefined;
      globalThis.document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }

  return { byOrder, connect, orderChanged };
});
