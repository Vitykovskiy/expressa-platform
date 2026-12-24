import type { ProductRule } from "./option-tree.types";

export function defaultProductGroups(
  inherited: readonly string[],
  rules: readonly ProductRule[],
) {
  const ids = new Set(inherited);

  for (const rule of rules) {
    if (rule.mode === "exclude") {
      ids.delete(rule.groupId);
    } else if (rule.mode === "include") {
      ids.add(rule.groupId);
    }
  }

  return [...ids];
}

export function orderedProductGroups(
  defaults: readonly string[],
  rules: readonly ProductRule[],
) {
  const positions = new Map(
    rules.map((rule) => [rule.groupId, rule.sortOrder]),
  );
  const position = (id: string) => positions.get(id) ?? Number.MAX_SAFE_INTEGER;

  return [...defaults].sort((a, b) => position(a) - position(b));
}

export function hasProductOverride(rule: ProductRule) {
  return (
    rule.required !== null ||
    rule.singleSelection !== null ||
    rule.options.length > 0
  );
}

export function keepProductRule(rule: ProductRule) {
  return (
    rule.mode !== "inherit" ||
    rule.sortOrder !== undefined ||
    hasProductOverride(rule)
  );
}

export function sameProductRules(
  left: readonly ProductRule[],
  right: readonly ProductRule[],
) {
  if (left.length !== right.length) {
    return false;
  }

  // В массиве правил только взаимный порядок добавленных групп задаёт порядок по умолчанию.
  const included = right.filter((rule) => rule.mode === "include");
  const original = new Map(right.map((rule) => [rule.groupId, rule]));
  let index = 0;

  for (const rule of left) {
    const before = original.get(rule.groupId);

    if (
      rule.mode === "include" &&
      included[index++]?.groupId !== rule.groupId
    ) {
      return false;
    }

    if (
      !before ||
      before.mode !== rule.mode ||
      before.sortOrder !== rule.sortOrder ||
      before.required !== rule.required ||
      before.singleSelection !== rule.singleSelection ||
      before.options.length !== rule.options.length
    ) {
      return false;
    }

    for (const option of rule.options) {
      const saved = before.options.find((item) => item.id === option.id);

      if (
        !saved ||
        saved.hidden !== option.hidden ||
        saved.priceDelta !== option.priceDelta
      ) {
        return false;
      }
    }
  }

  return true;
}

export function moveProductGroup(
  rules: readonly ProductRule[],
  defaults: readonly string[],
  from: number,
  to: number,
) {
  const ids = orderedProductGroups(defaults, rules);
  const source = ids[from];

  if (source === undefined || ids[to] === undefined || from === to) {
    return rules;
  }

  ids.splice(from, 1);
  ids.splice(to, 0, source);

  // При возврате к исходной очереди снова следуем за категорией.
  const custom = ids.some((id, index) => id !== defaults[index]);
  const next = new Map(rules.map((rule) => [rule.groupId, rule]));

  ids.forEach((groupId, index) => {
    const current = next.get(groupId) ?? {
      groupId,
      mode: "inherit",
      required: null,
      singleSelection: null,
      options: [],
    };

    next.set(groupId, { ...current, sortOrder: custom ? index : undefined });
  });

  return [...next.values()].filter(keepProductRule);
}
