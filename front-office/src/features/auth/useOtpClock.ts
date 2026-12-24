import { onBeforeUnmount, readonly, shallowRef } from "vue";

import { getSessionDependencies } from "@/entities/customer/model/session.store.dependencies";

export function useOtpClock() {
  const sampledAt = shallowRef(getSessionDependencies().now());
  const timer = setInterval(refreshClock, 1000);

  window.addEventListener("pageshow", refreshClock);
  document.addEventListener("visibilitychange", refreshClock);

  onBeforeUnmount(() => {
    clearInterval(timer);
    window.removeEventListener("pageshow", refreshClock);
    document.removeEventListener("visibilitychange", refreshClock);
  });

  function refreshClock(): number {
    const now = getSessionDependencies().now();

    sampledAt.value = now;

    return now;
  }

  return { sampledAt: readonly(sampledAt), refreshClock };
}
