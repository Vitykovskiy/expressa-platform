import { nextTick, onMounted, onScopeDispose, ref, watch } from "vue";
import type { Ref } from "vue";
import { DATE_FOOTER_IDLE_MS, SCROLL_THRESHOLD } from "./OrdersPage.constants";

export function useOrderDateFooter(
  queue: Readonly<Ref<HTMLElement | null>>,
  items: Readonly<Ref<HTMLElement | null>>,
  footer: Readonly<Ref<HTMLElement | null>>,
  enabled: Readonly<Ref<boolean>>,
) {
  const visible = ref(false);
  const shortQueue = ref(false);
  const calendarOpen = ref(false);
  let idleTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  let lastTop = 0;
  let touchY = 0;

  function hide() {
    globalThis.clearTimeout(idleTimer);
    visible.value = false;
  }

  function postpone() {
    globalThis.clearTimeout(idleTimer);
    if (!visible.value || calendarOpen.value) {
      return;
    }

    idleTimer = globalThis.setTimeout(() => {
      const panel = footer.value;

      if (
        !panel?.querySelector(":focus-visible") &&
        !panel?.matches(":focus-visible") &&
        !(
          globalThis.matchMedia("(hover: hover)").matches &&
          panel?.matches(":hover")
        )
      ) {
        hide();
      }
    }, DATE_FOOTER_IDLE_MS);
  }

  function atEnd(list: HTMLElement) {
    return list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
  }

  function reveal() {
    const list = queue.value;

    if (!enabled.value || !list || calendarOpen.value) {
      return;
    }

    // При переходе прямо в конец оставляем кнопки последнего заказа над панелью.
    const pinLast = !visible.value && !shortQueue.value && atEnd(list);

    visible.value = true;
    if (pinLast) {
      void nextTick(() => {
        if (visible.value) {
          list.scrollTop = list.scrollHeight;
        }
      });
    }

    postpone();
  }

  function toggle(event: MouseEvent) {
    if (visible.value) {
      hide();

      return;
    }

    reveal();
    if (event.detail === 0) {
      void nextTick(() => footer.value?.focus({ preventScroll: true }));
    }
  }

  function onScroll() {
    const list = queue.value;

    if (!list || calendarOpen.value) {
      return;
    }

    const top = Math.max(0, list.scrollTop);
    const delta = top - lastTop;

    if (Math.abs(delta) < SCROLL_THRESHOLD && top !== 0) {
      return;
    }

    lastTop = top;
    if (delta > 0) {
      reveal();
    } else if (delta < 0) {
      hide();
    }
  }

  // На нижней границе колёсико и жест не меняют scrollTop.
  function onBoundaryGesture(delta: number) {
    const list = queue.value;

    if (!list || calendarOpen.value) {
      return;
    }

    if (delta < 0) {
      hide();
    } else if (delta > 0 && atEnd(list)) {
      reveal();
    }
  }

  function onWheel(event: WheelEvent) {
    onBoundaryGesture(event.deltaY);
  }

  function beginTouch(event: TouchEvent) {
    touchY = event.touches[0]?.clientY ?? 0;
  }

  function moveTouch(event: TouchEvent) {
    const current = event.touches[0]?.clientY;

    if (
      current !== undefined &&
      Math.abs(current - touchY) > SCROLL_THRESHOLD
    ) {
      onBoundaryGesture(touchY - current);
      touchY = current;
    }
  }

  function restoreScroll(position: number) {
    const list = queue.value;

    if (list) {
      list.scrollTop = position;
      lastTop = list.scrollTop;
    }
  }

  function measure() {
    if (queue.value && items.value) {
      shortQueue.value = items.value.offsetHeight <= queue.value.clientHeight;
    }
  }

  const observer = new ResizeObserver(measure);

  onMounted(() => {
    if (queue.value && items.value) {
      observer.observe(queue.value);
      observer.observe(items.value);
      measure();
    }
  });
  watch(enabled, (active) => {
    if (!active) {
      calendarOpen.value = false;
      hide();
    }
  });
  watch(calendarOpen, postpone);
  onScopeDispose(() => {
    observer.disconnect();
    globalThis.clearTimeout(idleTimer);
  });

  return {
    visible,
    shortQueue,
    calendarOpen,
    hide,
    postpone,
    toggle,
    onScroll,
    onWheel,
    beginTouch,
    moveTouch,
    restoreScroll,
  };
}
