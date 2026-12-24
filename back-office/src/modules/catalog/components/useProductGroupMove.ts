import { onBeforeUnmount, ref, shallowRef } from "vue";

export function useProductGroupMove(move: (from: number, to: number) => void) {
  const menu = ref("");
  const drag = shallowRef<{
    from: number;
    to: number;
    offset: number;
    step: number;
  } | null>(null);
  let cancelPointer: (() => void) | undefined;
  let suppressClick = false;

  function cancel() {
    cancelPointer?.();
    menu.value = "";
  }

  onBeforeUnmount(cancel);

  function toggleMenu(event: MouseEvent, id: string) {
    if (!suppressClick || event.detail === 0) {
      menu.value = menu.value === id ? "" : id;
    }

    suppressClick = false;
  }

  function rowStyle(index: number) {
    const state = drag.value;

    if (!state) {
      return;
    }

    const { from, to, step } = state;
    let offset = 0;

    if (index === from) {
      offset = state.offset;
    } else if (index >= to && index < from) {
      offset = step;
    } else if (index <= to && index > from) {
      offset = -step;
    }

    return offset ? { transform: "translateY(" + offset + "px)" } : undefined;
  }

  function start(event: PointerEvent, from: number) {
    const handle = event.currentTarget;

    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !(handle instanceof HTMLButtonElement) ||
      handle.disabled
    ) {
      return;
    }

    const list = handle.closest("fieldset");
    const scrollContainer = handle.closest(".operations-modal__body");

    if (!list || !(scrollContainer instanceof HTMLElement)) {
      return;
    }

    cancelPointer?.();
    suppressClick = false;
    const { pointerId, clientY: startY } = event;
    const body = scrollContainer;
    const initialScroll = body.scrollTop;
    const rows = Array.from(
      list.querySelectorAll<HTMLElement>(".group.active"),
    );
    const first = rows[0];
    const last = rows.at(-1);
    const source = rows[from];

    if (!first || !last || !source) {
      return;
    }

    const container = list;
    const gap = parseFloat(getComputedStyle(container).rowGap);
    let y = startY;
    let frame = 0;

    const edges = { first, last, source };

    function preview() {
      const bounds = body.getBoundingClientRect();
      const previous = body.scrollTop;

      if (
        y < bounds.top + 36 &&
        edges.first.getBoundingClientRect().top < bounds.top
      ) {
        body.scrollTop -= 8;
      } else if (
        y > bounds.bottom - 36 &&
        edges.last.getBoundingClientRect().bottom > bounds.bottom
      ) {
        body.scrollTop += 8;
      }

      // offsetTop не зависит от сдвига соседних строк при перетаскивании.
      const pointer = y - container.getBoundingClientRect().top;
      const { offsetHeight: height, offsetTop: top } = edges.source;
      const min = edges.first.offsetTop - top;
      const max = edges.last.offsetTop + edges.last.offsetHeight - top - height;
      const delta = y - startY + body.scrollTop - initialScroll;
      let to = 0;

      for (const [index, row] of rows.entries()) {
        const center = row.offsetTop + row.offsetHeight / 2;

        if (
          index !== from &&
          (pointer > center || (pointer === center && index > from))
        ) {
          to += 1;
        }
      }

      drag.value = {
        from,
        to,
        step: height + gap,
        offset: Math.min(max, Math.max(min, delta)),
      };

      if (previous !== body.scrollTop) {
        frame = requestAnimationFrame(preview);
      }
    }

    function track(e: PointerEvent) {
      if (
        e.pointerId !== pointerId ||
        (!drag.value && Math.abs(e.clientY - startY) < 5)
      ) {
        return;
      }

      menu.value = "";
      suppressClick = true;
      y = e.clientY;
      cancelAnimationFrame(frame);
      preview();
    }

    function finish(e: PointerEvent) {
      if (e.pointerId !== pointerId) {
        return;
      }

      const position = drag.value;

      cancelPointer?.();
      if (e.type === "pointerup" && position && position.to !== from) {
        move(from, position.to);
      }
    }

    handle.setPointerCapture(pointerId);
    handle.addEventListener("pointermove", track);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("lostpointercapture", finish);
    handle.addEventListener("pointercancel", finish);
    cancelPointer = () => {
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", track);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("lostpointercapture", finish);
      handle.removeEventListener("pointercancel", finish);
      if (handle.hasPointerCapture(pointerId)) {
        handle.releasePointerCapture(pointerId);
      }

      drag.value = null;
      cancelPointer = undefined;
    };
  }

  return { menu, drag, start, cancel, toggleMenu, rowStyle };
}
