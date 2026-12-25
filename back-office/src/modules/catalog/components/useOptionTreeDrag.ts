import { nextTick, onBeforeUnmount, onDeactivated, ref, shallowRef } from "vue";
import type { Ref } from "vue";
import { optionDropTarget } from "./option-tree-placement";
import type { OptionNode } from "../option-tree.types";
import type {
  OptionDropTarget,
  OptionTreeRow,
  OptionGroups,
} from "./OptionTreeLevel.types";
import {
  MOVE_THRESHOLD,
  OUTDENT_DISTANCE,
  PREVIEW_GAP,
  PREVIEW_HEIGHT,
  SCROLL_DELAY_MS,
  SCROLL_EDGE,
  SCROLL_STEP,
} from "./useOptionTreeDrag.constants";

function findTarget(
  tree: HTMLElement,
  rows: readonly OptionTreeRow[],
  groups: OptionGroups,
  source: OptionNode,
  deltaX: number,
  x: number,
  y: number,
): OptionDropTarget | null {
  const first = rows[0];
  const heading = tree.querySelector("thead");

  if (!first || !heading) {
    return null;
  }

  if (y < heading.getBoundingClientRect().bottom) {
    return optionDropTarget(rows, groups, source, first, "before");
  }

  if (source.parentId && deltaX <= -OUTDENT_DISTANCE) {
    const parent = rows.find((item) => item.node.key === source.parentId);

    return parent
      ? optionDropTarget(rows, groups, source, parent, "after")
      : null;
  }

  const entry = tree.ownerDocument.elementFromPoint(x, y)?.closest("tr.entry");

  if (entry && tree.contains(entry)) {
    const key = entry.parentElement?.id;
    const row = rows.find((item) => "option-item-" + item.node.key === key);
    const rect = entry.querySelector("td.label")?.getBoundingClientRect();

    if (!row || !rect) {
      return null;
    }

    if (
      row.node.kind === "section" &&
      y > rect.top + 10 &&
      (!row.collapsed || y < rect.bottom - 10)
    ) {
      const side = row.node.key === source.parentId ? "before" : "inside";

      return optionDropTarget(rows, groups, source, row, side);
    }

    const side = y < rect.top + rect.height / 2 ? "before" : "after";

    return optionDropTarget(rows, groups, source, row, side);
  }

  const root = groups.get(null)?.at(-1);
  const last = rows.find((item) => item.node === root);

  return last ? optionDropTarget(rows, groups, source, last, "after") : null;
}

export function useOptionTreeDrag(
  tree: Readonly<Ref<HTMLElement | null>>,
  rows: Readonly<Ref<readonly OptionTreeRow[]>>,
  groups: Readonly<Ref<OptionGroups>>,
  drop: (node: OptionNode, target: OptionDropTarget) => void,
) {
  const moveKey = ref("");
  const dragged = shallowRef<OptionNode | null>(null);
  const target = shallowRef<OptionDropTarget | null>(null);
  const previewTop = ref(0);
  let cancelPointer: (() => void) | undefined;
  let suppressClick = false;

  function cancel() {
    cancelPointer?.();
    moveKey.value = "";
  }

  function toggleMenu(event: MouseEvent, key: string) {
    if (!suppressClick || event.detail === 0) {
      moveKey.value = moveKey.value === key ? "" : key;

      const handle = event.currentTarget;

      if (moveKey.value && handle instanceof HTMLButtonElement) {
        handle.focus({ preventScroll: true });
        void nextTick(() => {
          handle
            .closest("tbody")
            ?.querySelector(".move")
            ?.scrollIntoView({ block: "nearest" });
        });
      }
    }

    suppressClick = false;
  }

  function start(event: PointerEvent, node: OptionNode) {
    const handle = event.currentTarget;
    const list = tree.value;
    const viewport = list?.closest<HTMLElement>(".operations-modal__body");

    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !(handle instanceof HTMLButtonElement) ||
      handle.disabled ||
      !list ||
      !viewport
    ) {
      return;
    }

    cancelPointer?.();
    suppressClick = false;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    const body =
      getComputedStyle(viewport).overflowY === "visible"
        ? (viewport.closest<HTMLElement>(".operations-modal") ?? viewport)
        : viewport;
    const root = list;
    const resize = new ResizeObserver(refreshPreview);
    let frame = 0;
    let direction = 0;
    let scrollFrom = 0;
    let x = startX;
    let y = startY;

    function preview(bounds: DOMRect) {
      const rect = root.getBoundingClientRect();
      const above = y - PREVIEW_GAP - PREVIEW_HEIGHT;
      const labelY = above < bounds.top ? y + PREVIEW_GAP : above;

      previewTop.value =
        Math.max(bounds.top, Math.min(labelY, bounds.bottom - PREVIEW_HEIGHT)) -
        rect.top;
      target.value =
        x < bounds.left ||
        x > bounds.right ||
        y < bounds.top ||
        y > bounds.bottom
          ? null
          : findTarget(
              root,
              rows.value,
              groups.value,
              node,
              x - startX,
              Math.max(rect.left + 1, Math.min(x, rect.right - 1)),
              y,
            );
    }

    function refreshPreview() {
      if (dragged.value === node) {
        preview(body.getBoundingClientRect());
      }
    }

    function scroll(time: number) {
      if (time >= scrollFrom) {
        const previous = body.scrollTop;

        body.scrollTop += direction * SCROLL_STEP;
        if (previous === body.scrollTop) {
          return;
        }
      }

      frame = requestAnimationFrame(scroll);
    }

    // Прокручиваем только при удержании у края. Само отпускание не сдвигает цель.
    function updateScroll(bounds: DOMRect) {
      let next = 0;

      if (y < bounds.top + SCROLL_EDGE) {
        next = -1;
      } else if (y > bounds.bottom - SCROLL_EDGE) {
        next = 1;
      }

      if (next === direction) {
        return;
      }

      cancelAnimationFrame(frame);
      direction = next;
      if (direction) {
        scrollFrom = performance.now() + SCROLL_DELAY_MS;
        frame = requestAnimationFrame(scroll);
      }
    }

    function track(e: PointerEvent) {
      if (e.pointerId !== pointerId) {
        return;
      }

      x = e.clientX;
      y = e.clientY;
      if (
        !dragged.value &&
        Math.hypot(x - startX, y - startY) < MOVE_THRESHOLD
      ) {
        return;
      }

      if (!dragged.value) {
        suppressClick = true;
        dragged.value = node;
        moveKey.value = "";
        // После смены ширины WebKit уточняет высоту ячеек к отрисовке кадра.
        // Обновляем позицию и при первом расчёте размеров, даже если курсор неподвижен.
        resize.observe(root);
        resize.observe(body);
      }

      const bounds = body.getBoundingClientRect();

      preview(bounds);
      if (e.type === "pointermove") {
        updateScroll(bounds);
      }
    }

    function finish(e: PointerEvent) {
      if (e.pointerId !== pointerId) {
        return;
      }

      // Отпускание без движения применяет ровно показанную позицию.
      if (
        dragged.value &&
        e.type === "pointerup" &&
        (e.clientX !== x || e.clientY !== y)
      ) {
        track(e);
      }

      const destination = target.value;

      cancelPointer?.();
      if (destination && e.type === "pointerup") {
        drop(node, destination);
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
    handle.addEventListener("pointermove", track, options);
    handle.addEventListener("pointerup", finish, options);
    handle.addEventListener("pointercancel", finish, options);
    handle.addEventListener("lostpointercapture", finish, options);
    body.addEventListener("scroll", refreshPreview, options);
    window.addEventListener("keydown", escape, { ...options, capture: true });
    window.addEventListener("blur", cancel, options);
    cancelPointer = () => {
      lifetime.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      if (handle.hasPointerCapture(pointerId)) {
        handle.releasePointerCapture(pointerId);
      }

      dragged.value = null;
      target.value = null;
      cancelPointer = undefined;
    };
  }

  onBeforeUnmount(cancel);
  onDeactivated(cancel);

  return { moveKey, dragged, target, previewTop, start, toggleMenu };
}
