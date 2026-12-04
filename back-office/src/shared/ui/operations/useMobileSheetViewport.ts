import { onMounted, onScopeDispose, readonly, shallowRef } from "vue";
import { MOBILE_SHEET_QUERY } from "./OperationsModal.constants";

export function useMobileSheetViewport() {
  const matchesMobileViewport = shallowRef(false);
  let stopWatchingViewport: (() => void) | null = null;

  onMounted(() => {
    const viewport = globalThis.matchMedia(MOBILE_SHEET_QUERY);
    const syncViewportMatch = () => {
      matchesMobileViewport.value = viewport.matches;
    };

    syncViewportMatch();
    viewport.addEventListener("change", syncViewportMatch);
    stopWatchingViewport = () =>
      viewport.removeEventListener("change", syncViewportMatch);
  });

  onScopeDispose(() => {
    stopWatchingViewport?.();
  });

  return readonly(matchesMobileViewport);
}
