import { isNonNegativeInt32 } from "./catalog-integer";
import { hasRequiredModifierDefaults } from "./modifier-option-defaults";
import type {
  AdminModifierGroup,
  AdminModifierOption,
  ModifierAdminErrorCode,
  ModifierGroupDetails,
  ModifierOptionDetails,
} from "./modifier-admin.policy.types";
import type {
  CatalogValidationField,
  CatalogValidationFields,
} from "./catalog-validation.types";

export class ModifierAdminError extends Error {
  readonly fields: readonly CatalogValidationField[];

  constructor(code: Exclude<ModifierAdminErrorCode, "MODIFIER_INVALID">);
  constructor(code: "MODIFIER_INVALID", fields: CatalogValidationFields);
  constructor(
    readonly code: ModifierAdminErrorCode,
    fields?: CatalogValidationFields,
  ) {
    super(code);
    this.fields = fields ?? [];
  }
}

function assertModifierGroupDetails(value: ModifierGroupDetails): void {
  if (value.name.trim() === "") {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "name", reason: "Must be a non-empty string" },
    ]);
  }

  if (!isNonNegativeInt32(value.minSelect)) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "minSelect", reason: "Must be a non-negative int32" },
    ]);
  }

  if (
    !isNonNegativeInt32(value.maxSelect) ||
    value.maxSelect < value.minSelect ||
    (value.selectionType === "single" && value.maxSelect !== 1)
  ) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "maxSelect", reason: "Must match selection type and minimum" },
    ]);
  }

  if (value.selectionType !== "single" && value.selectionType !== "multiple") {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "selectionType", reason: "Must be single or multiple" },
    ]);
  }
}

function assertModifierOptionDetails(value: ModifierOptionDetails): void {
  if (value.name.trim() === "") {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "name", reason: "Must be a non-empty string" },
    ]);
  }

  if (!isNonNegativeInt32(value.priceDelta)) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "priceDelta", reason: "Must be an int32" },
    ]);
  }

  if (!isNonNegativeInt32(value.sortOrder)) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "sortOrder", reason: "Must be a non-negative int32" },
    ]);
  }
}

export function assertPublishableModifierGroup(
  group: ModifierGroupDetails,
  options: readonly ModifierOptionDetails[],
): void {
  assertModifierGroupDetails(group);
  const orders = new Set<number>();

  for (const option of options) {
    assertModifierOptionDetails(option);
    if (orders.has(option.sortOrder)) {
      throw new ModifierAdminError("MODIFIER_INVALID", [
        { path: "options", reason: "Sort orders must be unique" },
      ]);
    }

    orders.add(option.sortOrder);
  }

  if (!group.sections) {
    assertRequiredModifierDefaults(group, options);
  } else if (options.length < group.minSelect) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "options", reason: "Too few options" },
    ]);
  }
}

function assertRequiredModifierDefaults(
  group: ModifierGroupDetails,
  options: readonly ModifierOptionDetails[],
): void {
  if (group.isActive && !hasRequiredModifierDefaults(group, options)) {
    throw new ModifierAdminError("MODIFIER_INVALID", [
      { path: "options", reason: "Must satisfy active group selection rules" },
    ]);
  }
}

export function assertCurrentModifierGroup(
  value: AdminModifierGroup | null,
): AdminModifierGroup {
  if (value === null) {
    throw new ModifierAdminError("MODIFIER_GROUP_NOT_FOUND");
  }

  if (value.archivedAt !== null) {
    throw new ModifierAdminError("MODIFIER_GROUP_ARCHIVED");
  }

  return value;
}

export function assertCurrentModifierOption(
  value: AdminModifierOption | null,
): AdminModifierOption {
  if (value === null) {
    throw new ModifierAdminError("MODIFIER_OPTION_NOT_FOUND");
  }

  if (value.archivedAt !== null) {
    throw new ModifierAdminError("MODIFIER_OPTION_ARCHIVED");
  }

  return value;
}

export function reorderCurrentModifierOptions(
  options: readonly AdminModifierOption[],
  groupId: string,
  optionIds: readonly string[],
): AdminModifierOption[] {
  const currentOptions = new Map<string, AdminModifierOption>();

  for (const option of options) {
    if (option.groupId === groupId && option.archivedAt === null) {
      currentOptions.set(option.id, option);
    }
  }

  if (
    optionIds.length !== currentOptions.size ||
    new Set(optionIds).size !== optionIds.length
  ) {
    throw new ModifierAdminError("MODIFIER_REORDER_INVALID");
  }

  return optionIds.map((id, sortOrder) => {
    const option = currentOptions.get(id);

    if (option === undefined) {
      throw new ModifierAdminError("MODIFIER_REORDER_INVALID");
    }

    return { ...option, sortOrder };
  });
}
