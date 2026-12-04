import type {
  ModifierGroupDetails,
  ModifierOptionDetails,
  ModifierOptionInput,
} from "./modifier-admin.policy.types";

export function normalizeModifierDefaults<Option extends ModifierOptionInput>(
  options: readonly Option[],
): Option[] {
  let first: Option | undefined;

  for (const option of options) {
    if (
      first === undefined ||
      option.sortOrder < first.sortOrder ||
      (option.sortOrder === first.sortOrder &&
        (option.id ?? "") < (first.id ?? ""))
    ) {
      first = option;
    }
  }

  return options.map((option) => ({ ...option, isDefault: option === first }));
}

export function hasRequiredModifierDefaults(
  group: Pick<ModifierGroupDetails, "minSelect" | "maxSelect">,
  options: readonly Pick<
    ModifierOptionDetails,
    "isAvailable" | "isDefault" | "priceDelta"
  >[],
): boolean {
  if (group.minSelect === 0) {
    return true;
  }

  const defaultOptions = options.filter(
    (option) => option.isAvailable && option.isDefault,
  );

  return (
    defaultOptions.length >= group.minSelect &&
    defaultOptions.length <= group.maxSelect &&
    defaultOptions.every((option) => option.priceDelta === 0)
  );
}
