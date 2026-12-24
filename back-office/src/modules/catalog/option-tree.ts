import type { CatalogData, CatalogModifierGroup } from "./catalog.types";
import type { OptionNode, OptionTree } from "./option-tree.types";
import { parseCatalogMoney } from "./catalog-pricing";

export function editNodes(
  data: CatalogData,
  group: CatalogModifierGroup,
): OptionNode[] {
  const options = data.modifierOptions.filter((o) => o.groupId === group.id);
  const nodes = [
    ...(group.sections ?? []).map((s) => ({
      kind: "section" as const,
      key: s.id,
      id: s.id,
      name: s.name,
      price: s.priceDelta?.toString() ?? "",
      parentId: s.parentId,
      isDefault: false,
      order: s.sortOrder,
    })),
    ...options.map((o) => ({
      kind: "option" as const,
      key: o.id,
      id: o.id,
      name: o.name,
      price: o.inheritsPrice ? "" : String(o.priceDelta),
      parentId: o.sectionId,
      isDefault:
        o.isDefault &&
        !o.priceDelta &&
        (group.sections !== undefined || group.minSelect > 0),
      order: o.sortOrder,
    })),
  ].sort((a, b) => a.order - b.order);

  return nodes;
}

export function parents(
  nodes: readonly OptionNode[],
  node: OptionNode,
): OptionNode[] {
  const path: OptionNode[] = [];
  let current = node;

  while (current.parentId) {
    const parent = nodes.find((n) => n.key === current.parentId);

    if (!parent || path.includes(parent)) {
      break;
    }

    path.push(parent);
    current = parent;
  }

  return path;
}

export function inheritedPrice(nodes: readonly OptionNode[], n: OptionNode) {
  return parents(nodes, n).find((p) => p.price !== "")?.price || "0";
}

export function groupNodesByParent(nodes: readonly OptionNode[]) {
  const groups = new Map<string | null, OptionNode[]>();

  for (const n of nodes) {
    const rows = groups.get(n.parentId) ?? [];

    rows.push(n);
    groups.set(n.parentId, rows);
  }

  return groups;
}

export function orderedNodes(nodes: readonly OptionNode[]): OptionNode[] {
  const groups = groupNodesByParent(nodes);
  const result: OptionNode[] = [];

  function append(key: string | null) {
    for (const n of groups.get(key) ?? []) {
      result.push(n);
      if (n.kind === "section") {
        append(n.key);
      }
    }
  }

  append(null);

  return result;
}

export function nodeError(
  nodes: readonly OptionNode[],
  required: boolean,
): string {
  const names = new Set<string>();

  if (required && !nodes.length) {
    return "Добавьте вариант для обязательного выбора";
  }

  if (orderedNodes(nodes).length !== nodes.length) {
    return "Проверьте вложенность групп";
  }

  for (const n of nodes) {
    if (!n.name.trim()) {
      return n.kind === "section"
        ? "Введите название группы"
        : "Введите название опции";
    }

    if (
      n.kind === "section" &&
      !nodes.some((child) => child.parentId === n.key)
    ) {
      return "Добавьте опцию в группу «" + n.name + "»";
    }

    if (n.price !== "" && parseCatalogMoney(n.price) === null) {
      return "Укажите доплату в целых рублях";
    }

    const name = n.name.trim().toLowerCase();

    if (n.kind === "option" && names.has(name)) {
      return "Названия опций должны различаться";
    }

    if (n.kind === "option") {
      names.add(name);
    }

    if (n.isDefault && Number(n.price || inheritedPrice(nodes, n)) > 0) {
      return "По умолчанию можно выбрать только бесплатную опцию";
    }
  }

  return "";
}

export function makeTree(
  nodes: readonly OptionNode[],
  required: boolean,
): OptionTree {
  const sections: OptionTree["sections"][number][] = [];
  const options: OptionTree["options"][number][] = [];

  orderedNodes(nodes).forEach((n, sortOrder) => {
    const item = {
      name: n.name.trim(),
      priceDelta: n.price === "" ? null : Number(n.price),
      sortOrder,
    };

    if (n.kind === "section") {
      sections.push({ ...item, id: n.key, parentId: n.parentId });
    } else {
      options.push({
        ...item,
        ...(n.id ? { id: n.id } : {}),
        sectionId: n.parentId,
        isDefault: n.isDefault,
      });
    }
  });

  return { required, sections, options };
}
