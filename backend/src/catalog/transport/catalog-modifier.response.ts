import type {
  AdminModifierGroup,
  AdminModifierOption,
} from "../domain/modifier-admin.policy.types";
import type {
  ModifierGroupResponseDto,
  ModifierOptionResponseDto,
} from "./catalog-modifiers.controller.dto";

export function modifierGroupResponse(
  group: AdminModifierGroup,
): ModifierGroupResponseDto {
  const {
    id,
    name,
    displayMode,
    selectionType,
    minSelect,
    maxSelect,
    isActive,
  } = group;

  return {
    id,
    name,
    displayMode,
    selectionType,
    minSelect,
    maxSelect,
    isActive,
    options: group.options.map(modifierOptionResponse),
  };
}

export function modifierOptionResponse(
  option: AdminModifierOption,
): ModifierOptionResponseDto {
  const { id, groupId, name, priceDelta, sortOrder, isDefault, isAvailable } =
    option;

  return { id, groupId, name, priceDelta, sortOrder, isDefault, isAvailable };
}
