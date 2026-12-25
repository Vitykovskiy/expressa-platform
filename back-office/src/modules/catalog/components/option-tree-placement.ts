import type { OptionNode } from "../option-tree.types";
import type {
  OptionDropTarget,
  OptionTreeRow,
  OptionGroups,
} from "./OptionTreeLevel.types";

export function visibleOptionRows(
  groups: OptionGroups,
  collapsed: ReadonlySet<string>,
) {
  const result: OptionTreeRow[] = [];

  function append(
    parentId: string | null,
    path: OptionNode[],
    guides: OptionTreeRow["guides"],
  ) {
    const items = groups.get(parentId) ?? [];

    items.forEach((node, index) => {
      const hidden = collapsed.has(node.key);
      const trail = parentId
        ? [...guides, { key: parentId, continues: index < items.length - 1 }]
        : [];

      result.push({ node, path, guides: trail.slice(-3), collapsed: hidden });
      if (node.kind === "section" && !hidden) {
        append(node.key, [...path, node], trail);
      }
    });
  }

  append(null, [], []);

  return result;
}

// Для линии вставки, подписи и записи используем одно место среди соседей.
// Нижний край раскрытой группы находится за последней видимой дочерней строкой.
export function optionDropTarget(
  rows: readonly OptionTreeRow[],
  groups: OptionGroups,
  source: OptionNode,
  row: OptionTreeRow,
  side: "before" | "inside" | "after",
): OptionDropTarget | null {
  const anchor = row.node;

  if (anchor.key === source.key || row.path.some((p) => p.key === source.key)) {
    return null;
  }

  const inside = side === "inside";
  const parent = inside ? anchor : row.path.at(-1);
  const parentId = parent?.key ?? null;
  const items = groups.get(parentId) ?? [];
  const siblings = items.filter((n) => n.key !== source.key);
  const index = inside
    ? 0
    : siblings.findIndex((n) => n.key === anchor.key) +
      Number(side === "after");

  if (source.parentId === parentId && items[index]?.key === source.key) {
    return null;
  }

  let lineKey = anchor.key;

  if (side === "after" && anchor.kind === "section") {
    for (const item of rows) {
      if (item.path.includes(anchor)) {
        lineKey = item.node.key;
      }
    }
  }

  const group = parent
    ? "В «" + (parent.name || "Новая группа") + "»"
    : "Без группы";
  const relation = side === "before" ? "перед" : "после";
  const position = inside
    ? "в начало"
    : relation + " «" + (anchor.name || "Новая строка") + "»";

  return {
    parentId,
    beforeId: siblings[index]?.key ?? null,
    lineKey,
    side: side === "before" ? "before" : "after",
    depth: Math.min(3, row.path.length + Number(inside)),
    description: group + " · " + position,
  };
}
