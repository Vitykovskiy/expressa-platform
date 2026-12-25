import { onBeforeUnmount, onDeactivated, ref, shallowRef } from "vue";

export function useCatalogRowMove(
  move: (from: number, to: number) => void,
  selectors: { list: string; rows: string; viewport: string; sticky?: string },
) {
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
  onDeactivated(cancel);

  function toggleMenu(event: MouseEvent, id: string) {
    if (!suppressClick || event.detail === 0) {
      menu.value = menu.value === id ? "" : id;

      // Safari не всегда переносит фокус при нажатии. Escape должен закрыть действия.
      if (menu.value && event.currentTarget instanceof HTMLButtonElement) {
        event.currentTarget.focus({ preventScroll: true });
      }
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

    const list = handle.closest(selectors.list);
    const scrollContainer = handle.closest(selectors.viewport);

    if (!list || !(scrollContainer instanceof HTMLElement)) {
      return;
    }

    cancelPointer?.();
    suppressClick = false;
    const { pointerId, clientY: startY } = event;
    const body = scrollContainer;
    const initialScroll = body.scrollTop;
    const rows = Array.from(list.querySelectorAll<HTMLElement>(selectors.rows));
    const first = rows[0];
    const last = rows.at(-1);
    const source = rows[from];

    if (!first || !last || !source) {
      return;
    }

    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const sticky = selectors.sticky
      ? body.querySelector<HTMLElement>(selectors.sticky)
      : null;
    let y = startY;
    let frame = 0;

    const edges = { first, last, source, list };

    function preview() {
      const bounds = body.getBoundingClientRect();
      const topEdge = bounds.top + (sticky?.offsetHeight ?? 0);
      const previous = body.scrollTop;

      // Соседи сдвигаются через transform. Их видимые границы уже не совпадают
      // с краями списка, поэтому для прокрутки используем исходные координаты.
      const origin =
        edges.list.getBoundingClientRect().top + edges.list.clientTop;
      const start = origin + edges.first.offsetTop;
      const end = origin + edges.last.offsetTop + edges.last.offsetHeight;

      if (y < topEdge + 36 && start < topEdge) {
        body.scrollTop -= Math.min(8, topEdge - start);
      } else if (y > bounds.bottom - 36 && end > bounds.bottom) {
        body.scrollTop += Math.min(8, end - bounds.bottom);
      }

      // Для раскрытой группы ориентиром служит её передний край.
      // Иначе ручку пришлось бы протянуть через все товары своей группы.
      const { offsetHeight: height, offsetTop: top } = edges.source;
      const min = edges.first.offsetTop - top;
      const max = edges.last.offsetTop + edges.last.offsetHeight - top - height;
      const delta = y - startY + body.scrollTop - initialScroll;
      const offset = Math.min(max, Math.max(min, delta));
      let to = from;

      for (const [index, row] of rows.entries()) {
        const center = row.offsetTop + row.offsetHeight / 2;

        if (index < from && top + offset <= center) {
          to -= 1;
        } else if (index > from && top + height + offset >= center) {
          to += 1;
        }
      }

      drag.value = {
        from,
        to,
        step: height + gap,
        offset,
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

      if (e.type === "pointerup" && drag.value && y !== e.clientY) {
        y = e.clientY;
        cancelAnimationFrame(frame);
        preview();
      }

      const position = drag.value;

      cancelPointer?.();
      if (e.type === "pointerup" && position && position.to !== from) {
        move(from, position.to);
      }
    }

    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    }

    handle.setPointerCapture(pointerId);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape, true);
    handle.addEventListener("pointermove", track);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("lostpointercapture", finish);
    handle.addEventListener("pointercancel", finish);
    cancelPointer = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape, true);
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
