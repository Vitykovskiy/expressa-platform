import type { OptionSection } from "../src/catalog/domain/option-tree.types";

export type ModifierSelectionType = "single" | "multiple";

export interface CategorySeed {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductSeed {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  portionLabel?: string | null;
  price: number | null;
  sortOrder: number;
  isActive: boolean;
  isAvailable: boolean;
}

export interface ProductPriceChoiceSeed {
  id: string;
  productId: string;
  portionLabel: string;
  price: number;
  sortOrder: number;
  isAvailable: boolean;
}

export interface ModifierGroupSeed {
  sections?: OptionSection[];
  id: string;
  name: string;
  selectionType: ModifierSelectionType;
  displayMode?: "buttons" | "picker";
  minSelect: number;
  maxSelect: number;
  isActive: boolean;
}

export interface ModifierOptionSeed {
  sectionId?: string;
  id: string;
  groupId: string;
  name: string;
  priceDelta: number;
  sortOrder: number;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface CategoryModifierGroupSeed {
  categoryId: string;
  groupId: string;
  sortOrder: number;
}

export interface CatalogSeed {
  categories: readonly CategorySeed[];
  products: readonly ProductSeed[];
  productPriceChoices: readonly ProductPriceChoiceSeed[];
  modifierGroups: readonly ModifierGroupSeed[];
  modifierOptions: readonly ModifierOptionSeed[];
  productModifierGroups: readonly {
    productId: string;
    groupId: string;
    sortOrder: number;
  }[];
  categoryModifierGroups: readonly CategoryModifierGroupSeed[];
}

type MenuPrice = readonly [portionLabel: string | null, price: number];
type MenuSizedPrice = readonly [portionLabel: string, price: number];

type MenuProductSeed =
  | readonly [id: number, name: string, description: string, price: MenuPrice]
  | readonly [
      id: number,
      name: string,
      description: string,
      small: MenuSizedPrice,
      large: MenuSizedPrice,
    ];

export type MenuCategorySeed = readonly [
  id: number,
  name: string,
  products: readonly MenuProductSeed[],
];
