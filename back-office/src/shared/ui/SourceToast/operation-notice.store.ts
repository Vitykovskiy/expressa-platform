import { defineStore } from "pinia";
import { onScopeDispose, readonly, shallowRef } from "vue";
import { TOAST_VISIBLE_MS } from "./SourceToast.constants";
import type {
  OperationNotice,
  OperationNoticeScope,
  SourceToastProps,
} from "./SourceToast.types";

export const useOperationNoticeStore = defineStore("operation-notice", () => {
  const current = shallowRef<OperationNotice | null>(null);
  let nextId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function keepVisible() {
    clearTimeout(timer);
    timer = undefined;
  }

  function clear(scope?: OperationNoticeScope) {
    if (scope !== undefined && current.value?.scope !== scope) {
      return;
    }

    keepVisible();
    current.value = null;
  }

  function show(
    type: SourceToastProps["type"],
    message: string,
    scope: OperationNoticeScope,
  ) {
    keepVisible();
    timer = setTimeout(clear, TOAST_VISIBLE_MS);
    current.value = { type, message, scope, id: ++nextId };
  }

  onScopeDispose(clear);

  return { current: readonly(current), show, clear, keepVisible };
});
