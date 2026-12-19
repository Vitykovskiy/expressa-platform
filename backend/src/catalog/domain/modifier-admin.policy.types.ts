import type {
  CatalogModifierSelectionType,
  ModifierDisplayMode,
} from "./catalog.types";

export type ModifierAdminErrorCode =
  | "MODIFIER_GROUP_NOT_FOUND"
  | "MODIFIER_GROUP_ARCHIVED"
  | "MODIFIER_OPTION_NOT_FOUND"
  | "MODIFIER_OPTION_ARCHIVED"
  | "MODIFIER_INVALID"
  | "MODIFIER_REORDER_INVALID";
export type ModifierGroupDetails = {
  name: string;
  displayMode: ModifierDisplayMode;
  selectionType: CatalogModifierSelectionType;
  minSelect: number;
  maxSelect: number;
  isActive: boolean;
};
export type ModifierOptionDetails = {
  name: string;
  priceDelta: number;
  sortOrder: number;
  isDefault: boolean;
  isAvailable: boolean;
};
export type ModifierOptionInput = ModifierOptionDetails & { id?: string };
export type AdminModifierOption = ModifierOptionDetails & {
  id: string;
  groupId: string;
  archivedAt: Date | null;
};
export type AdminModifierGroup = ModifierGroupDetails & {
  id: string;
  archivedAt: Date | null;
  options: AdminModifierOption[];
};
