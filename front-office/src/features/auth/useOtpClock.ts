import { onBeforeUnmount, readonly, shallowRef } from "vue";

export function useOtpClock() {
  const sampledAt = shallowRef(Date.now());
  const timer = setInterval(refreshClock, 1000);

  window.addEventListener("pageshow", refreshClock);
  document.addEventListener("visibilitychange", refreshClock);

  onBeforeUnmount(() => {
    clearInterval(timer);
    window.removeEventListener("pageshow", refreshClock);
    document.removeEventListener("visibilitychange", refreshClock);
  });

  function refreshClock(): number {
    const now = Date.now();

    sampledAt.value = now;

    return now;
  }

  return { sampledAt: readonly(sampledAt), refreshClock };
}
