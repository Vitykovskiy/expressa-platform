import { defineStore } from "pinia";
import { onScopeDispose, readonly, shallowRef } from "vue";
import type {
  OperationNotice,
  OperationNoticeScope,
  SourceToastProps,
} from "./SourceToast.types";

export const useOperationNoticeStore = defineStore("operation-notice", () => {
  const current = shallowRef<OperationNotice | null>(null);
  let nextId = 0;

  function clear(scope?: OperationNoticeScope) {
    if (scope !== undefined && current.value?.scope !== scope) {
      return;
    }

    current.value = null;
  }

  function show(
    type: SourceToastProps["type"],
    message: string,
    scope: OperationNoticeScope,
  ) {
    current.value = { type, message, scope, id: ++nextId };
  }

  onScopeDispose(clear);

  return { current: readonly(current), show, clear };
});
