import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import type {
  OperationNotice,
  OperationNoticeScope,
  SourceToastProps,
} from "./SourceToast.types";

export const useOperationNoticeStore = defineStore("operation-notice", () => {
  const current = shallowRef<OperationNotice | null>(null);
  const dialogHosts = shallowRef<readonly globalThis.HTMLElement[]>([]);
  const activeDialog = computed(() => dialogHosts.value.at(-1) ?? null);
  let nextId = 0;

  function registerDialog(host: globalThis.HTMLElement) {
    dialogHosts.value = [...dialogHosts.value, host];

    return () => {
      dialogHosts.value = dialogHosts.value.filter((dialog) => dialog !== host);
    };
  }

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

  return {
    current: readonly(current),
    activeDialog,
    registerDialog,
    show,
    clear,
  };
});
