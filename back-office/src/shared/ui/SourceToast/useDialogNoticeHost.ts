import { watch } from "vue";
import type { Ref } from "vue";
import { useOperationNoticeStore } from "./operation-notice.store";

// Слот Snackbar переносится в верхний открытый диалог, внутрь его focus trap.
export function useDialogNoticeHost(
  host: Readonly<Ref<globalThis.HTMLElement | null>>,
  isOpen: () => boolean,
) {
  const notice = useOperationNoticeStore();

  watch(
    [host, isOpen],
    ([element, open], _previous, onCleanup) => {
      if (open && element !== null) {
        onCleanup(notice.registerDialog(element));
      }
    },
    { flush: "post" },
  );
}
