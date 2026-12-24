import type { OptionSection, ProductOptionRule } from "./option-tree.types";
import type { modifierSelectionTypes } from "./catalog.constants";

export type ModifierDisplayMode = "buttons" | "picker";

export type CatalogModifierSelectionType =
  (typeof modifierSelectionTypes)[number];

export type CatalogCategoryCandidate = {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  archivedAt: Date | null;
};

export type CatalogProductCandidate = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number | null;
  sortOrder: number;
  isActive: boolean;
  isAvailable: boolean;
  archivedAt: Date | null;
};

export type CatalogV3ProductCandidate = CatalogProductCandidate & {
  optionRules?: ProductOptionRule[];
  imageId: string | null;
  portionLabel: string | null;
};

export type CatalogModifierGroupCandidate = {
  productId?: string;
  sections?: OptionSection[];
  id: string;
  name: string;
  displayMode: ModifierDisplayMode;
  selectionType: CatalogModifierSelectionType;
  minSelect: number;
  maxSelect: number;
  isActive: boolean;
  archivedAt: Date | null;
};

export type CatalogModifierOptionCandidate = {
  productId?: string;
  sectionId?: string | null;
  inheritsPrice?: boolean;
  id: string;
  groupId: string;
  name: string;
  priceDelta: number;
  sortOrder: number;
  isDefault: boolean;
  isAvailable: boolean;
  archivedAt: Date | null;
};

export type CatalogCategoryModifierGroupCandidate = {
  productId?: string;
  categoryId: string;
  groupId: string;
  sortOrder: number;
};

export type CatalogV3Candidates = {
  categories: CatalogCategoryCandidate[];
  products: CatalogV3ProductCandidate[];
  modifierGroups: CatalogModifierGroupCandidate[];
  modifierOptions: CatalogModifierOptionCandidate[];
  categoryModifierGroups: CatalogCategoryModifierGroupCandidate[];
  priceChoices: Array<{
    id: string;
    productId: string;
    portionLabel: string;
    price: number;
    sortOrder: number;
    isAvailable: boolean;
    archivedAt: Date | null;
  }>;
};

export type PublicMenuModifierGroup = {
  sections?: OptionSection[];
  id: string;
  name: string;
  displayMode: ModifierDisplayMode;
  selectionType: CatalogModifierSelectionType;
  minSelect: number;
  maxSelect: number;
  options: PublicMenuModifierOption[];
};

export type PublicMenuModifierOption = {
  sectionId?: string | null;
  sortOrder?: number;
  id: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
};

/** Проекция цен v3 намеренно не описывает физические единицы измерения. */
export type PublicMenuV3PriceChoice = {
  id: string;
  portionLabel: string;
  price: number;
  isAvailable: boolean;
};

export type PublicMenuV3Product = {
  id: string;
  imageId: string | null;
  name: string;
  description: string;
  price: number | null;
  portionLabel: string | null;
  isAvailable: boolean;
  priceChoices: PublicMenuV3PriceChoice[];
  modifierGroups: PublicMenuModifierGroup[];
};

export type PublicMenuV3Category = {
  id: string;
  name: string;
  description: string;
  products: PublicMenuV3Product[];
};

export type PublicMenuV3 = {
  acceptsNewOrders: boolean;
  categories: PublicMenuV3Category[];
};
