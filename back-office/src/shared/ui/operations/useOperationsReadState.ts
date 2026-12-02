import {
  computed,
  inject,
  onMounted,
  onScopeDispose,
  provide,
  readonly,
  shallowRef,
  watch,
} from "vue";
import { ONLINE_STATUS } from "./useOperationsReadState.constants";
import type { OperationsReadFailure } from "./OperationsScreenState.types";

export function provideOnlineStatus() {
  const online = shallowRef(globalThis.navigator.onLine);
  const status = readonly(online);

  function update() {
    online.value = globalThis.navigator.onLine;
  }

  provide(ONLINE_STATUS, status);
  onMounted(() => {
    globalThis.addEventListener("online", update);
    globalThis.addEventListener("offline", update);
    update();
  });
  onScopeDispose(() => {
    globalThis.removeEventListener("online", update);
    globalThis.removeEventListener("offline", update);
  });

  return status;
}

export function useOperationsReadState(
  failed: () => boolean,
  readRevision: () => number,
) {
  const online = inject(ONLINE_STATUS);
  const interrupted = shallowRef(online?.value === false);

  if (online !== undefined) {
    watch(
      online,
      (available) => {
        if (!available) {
          interrupted.value = true;
        }
      },
      { flush: "sync" },
    );
  }

  watch(readRevision, () => {
    if (online?.value !== false && !failed()) {
      interrupted.value = false;
    }
  });

  return computed<OperationsReadFailure | null>(() => {
    if (online?.value === false) {
      return "offline";
    }

    return interrupted.value || failed() ? "unavailable" : null;
  });
}
