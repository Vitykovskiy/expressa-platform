import {
  computed,
  inject,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import { useRoute } from "vue-router";

import { useSessionStore } from "@/entities/customer/model/session.store";
import { routePaths } from "@/shared/config/customer-routes.constants";
import { apiClientKey } from "@/shared/api/client";
import { createOrdersApi } from "@/shared/api/orders.api";
import { activeOrderCountIntervalMs } from "./App.constants";

export function useActiveOrderCount() {
  const client = inject(apiClientKey);
  const orders = client === undefined ? undefined : createOrdersApi(client);
  const session = useSessionStore();
  const route = useRoute();
  const accountId = computed(() =>
    session.currentProfile?.registered ? session.currentProfile.id : null,
  );
  const count = shallowRef(0);
  let accountRevision = 0;
  let mounted = false;
  let pendingRevision: number | null = null;
  let queued = false;
  let pollTimer: number | undefined;

  watch([accountId, () => route.path], ([id], [previousId]) => {
    if (id !== previousId) {
      accountRevision += 1;
      count.value = 0;
      queued = false;
    }

    void refresh();
  });

  onMounted(() => {
    mounted = true;
    document.addEventListener("visibilitychange", onVisibilityChange);
    pollTimer = window.setInterval(requestRefresh, activeOrderCountIntervalMs);
    requestRefresh();
  });

  onUnmounted(() => {
    mounted = false;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.clearInterval(pollTimer);
  });

  function onVisibilityChange(): void {
    void refresh();
  }

  function requestRefresh(activeCount?: number): void {
    if (activeCount !== undefined && accountId.value !== null) {
      count.value = activeCount;

      return;
    }

    void refresh();
  }

  async function refresh(): Promise<void> {
    const customer = accountId.value;

    if (
      !mounted ||
      customer === null ||
      route.path === routePaths.orders ||
      orders === undefined ||
      document.hidden
    ) {
      return;
    }

    const revision = accountRevision;

    if (pendingRevision === revision) {
      queued = true;

      return;
    }

    pendingRevision = revision;
    const isCurrent = () =>
      mounted &&
      route.path !== routePaths.orders &&
      revision === accountRevision &&
      accountId.value === customer;

    try {
      const nextCount = await session.readProtected(
        orders.getActiveOrderCount,
        isCurrent,
      );

      if (isCurrent()) {
        count.value = nextCount;
      }
    } catch {
      if (isCurrent()) {
        count.value = 0;
      }
    } finally {
      if (pendingRevision === revision) {
        pendingRevision = null;
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    }
  }

  return { count, requestRefresh };
}
