import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import { readReminders } from "./order-reminders.api";
import type { OrderReminder } from "./order-reminders.types";
import type { OrdersContext } from "./orders.types";
import { ORDERS_POLL_INTERVAL } from "./orders.constants";

function identity(item: OrderReminder) {
  return `${item.orderId}:${item.reason}:${item.reminderNumber ?? 0}`;
}

export const useOrderRemindersStore = defineStore("order-reminders", () => {
  const current = shallowRef<readonly OrderReminder[]>([]);
  const byOrder = computed(
    () => new Map(current.value.map((item) => [item.orderId, item])),
  );
  const dismissed = shallowRef(new Set<string>());
  const critical = computed(() =>
    current.value.filter(
      (item) => item.critical && !dismissed.value.has(identity(item)),
    ),
  );
  let requestRefresh: (() => void) | undefined;
  let key = "";
  let controller: AbortController | null = null;
  let timer: number | undefined;

  function readDismissed() {
    try {
      const keys = globalThis.localStorage.getItem(key)?.split(",") ?? [];

      dismissed.value = new Set(keys);
    } catch {
      // При запрете хранилища подтверждение просмотра действует до перезагрузки.
    }
  }

  function storeDismissed(keys: Set<string>) {
    dismissed.value = keys;
    try {
      if (keys.size) {
        globalThis.localStorage.setItem(key, [...keys].join(","));
      } else {
        globalThis.localStorage.removeItem(key);
      }
    } catch {
      // Ограничения браузера не должны блокировать работу с очередью.
    }
  }

  function dismiss() {
    const seen = new Set(dismissed.value);

    for (const item of critical.value) {
      seen.add(identity(item));
    }

    storeDismissed(seen);
  }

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
    key = "expressa.staff.reminders." + context.identityId;
    dismissed.value = new Set();
    readDismissed();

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
        const ids = new Set(result.map(identity));
        const keep = new Set([...dismissed.value].filter((id) => ids.has(id)));

        if (keep.size !== dismissed.value.size) {
          storeDismissed(keep);
        }

        current.value = result;
      }

      timer = globalThis.setTimeout(() => void refresh(), ORDERS_POLL_INTERVAL);
    }

    function onStorage(event: globalThis.StorageEvent) {
      if (event.key === key) {
        readDismissed();
      }
    }

    function onVisibility() {
      void refresh();
    }

    requestRefresh = onVisibility;
    globalThis.document.addEventListener("visibilitychange", onVisibility);
    globalThis.addEventListener("storage", onStorage);
    void refresh();

    return () => {
      requestRefresh = undefined;
      globalThis.document.removeEventListener("visibilitychange", onVisibility);
      globalThis.removeEventListener("storage", onStorage);
      stop();
    };
  }

  return { byOrder, critical, dismiss, connect, orderChanged };
});
