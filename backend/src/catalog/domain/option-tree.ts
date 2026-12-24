import type { OptionTree } from "./option-tree.types";
import type {
  AdminModifierGroup,
  ModifierOptionInput,
} from "./modifier-admin.policy.types";
import { ModifierAdminError } from "./modifier-admin.policy";

function invalid(reason: string): never {
  throw new ModifierAdminError("MODIFIER_INVALID", [{ path: "tree", reason }]);
}

// A null price inherits the closest explicitly priced ancestor, including zero.
export function resolveTree(
  tree: OptionTree,
  before: AdminModifierGroup | null,
): ModifierOptionInput[] {
  const sections = new Map(tree.sections.map((s) => [s.id, s]));
  const ids = new Set<string>();
  const used = new Set<string>();
  const sorted = [...tree.sections, ...tree.options].map((x) => x.sortOrder);

  if (
    sections.size !== tree.sections.length ||
    new Set(sorted).size !== sorted.length
  ) {
    invalid("Duplicate section or position");
  }

  if (tree.required && !tree.options.length) {
    invalid("A required category needs an option");
  }

  if (tree.options.filter((o) => o.isDefault).length > 1) {
    invalid("Only one default option is allowed");
  }

  const labels = new Set<string>();
  const resolved = tree.options.map((o) => {
    const original = before?.options.find((opt) => opt.id === o.id);

    if (o.id) {
      if (!original || ids.has(o.id) || sections.has(o.id)) {
        invalid("Unknown or duplicate option");
      }

      ids.add(o.id);
    }

    const label = o.name.toLowerCase();

    if (labels.has(label)) {
      invalid("Duplicate option name");
    }

    labels.add(label);
    let id = o.sectionId;
    let price = o.priceDelta;
    const path = new Set<string>();

    while (id !== null) {
      const section = sections.get(id);

      if (!section || path.has(id)) {
        invalid("Invalid section hierarchy");
      }

      used.add(id);
      path.add(id);
      price ??= section.priceDelta;
      id = section.parentId;
    }

    if (o.isDefault && (price ?? 0) !== 0) {
      invalid("The default option must be free");
    }

    return {
      id: o.id,
      name: o.name,
      sectionId: o.sectionId,
      inheritsPrice: o.priceDelta === null,
      priceDelta: price ?? 0,
      sortOrder: o.sortOrder,
      isDefault: o.isDefault,
      isAvailable: original?.isAvailable ?? true,
    };
  });

  if (used.size !== sections.size) {
    invalid("All sections must contain options");
  }

  return resolved;
}
