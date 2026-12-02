import { watch } from "vue";
import type { Ref } from "vue";
import { useOperationNoticeStore } from "./operation-notice.store";

// VDialog умеет замыкать Tab между кнопками, но сначала фокус может
// стоять на самой оболочке — в том числе после исчезновения уведомления.
function wrapBackwardTab(event: KeyboardEvent) {
  const content = event.currentTarget;

  if (
    !(content instanceof globalThis.HTMLElement) ||
    event.key !== "Tab" ||
    !event.shiftKey ||
    event.target !== content
  ) {
    return;
  }

  const controls = content.querySelectorAll<globalThis.HTMLElement>(
    "button, a[href], input, select, textarea, [tabindex]",
  );
  const focusable = Array.from(controls).filter(
    (control) =>
      control.tabIndex >= 0 &&
      !control.matches(":disabled") &&
      !control.closest("[inert]") &&
      control.getClientRects().length > 0,
  );

  event.preventDefault();
  focusable.at(-1)?.focus({ preventScroll: true });
}

// Уведомление остаётся в области фокуса верхнего открытого диалога.
export function useDialogNoticeHost(
  host: Readonly<Ref<globalThis.HTMLElement | null>>,
  isOpen: () => boolean,
) {
  const notice = useOperationNoticeStore();

  watch(
    [host, isOpen],
    ([element, open], _previous, onCleanup) => {
      const content = element?.closest<globalThis.HTMLElement>(
        ".v-dialog > .v-overlay__content",
      );

      if (open && content) {
        content.classList.add("staff-dialog-notice-host");
        const unregister = notice.registerDialog(content);

        content.addEventListener("keydown", wrapBackwardTab);

        onCleanup(() => {
          content.removeEventListener("keydown", wrapBackwardTab);
          unregister();
          content.classList.remove("staff-dialog-notice-host");
        });
      }
    },
    { flush: "post" },
  );
}
