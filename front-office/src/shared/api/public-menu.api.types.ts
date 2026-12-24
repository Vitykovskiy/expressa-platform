export type PublicMenuApi = { getMenu(): Promise<PublicMenu> };
export type PublicMenu = {
  acceptsNewOrders: boolean;
  categories: PublicMenuCategory[];
};
export type PublicMenuCategory = {
  id: string;
  name: string;
  description: string;
  products: PublicMenuProduct[];
};

/** Подписи предназначены для отображения, а не для извлечения числовых величин. */
export type PublicMenuProduct = {
  id: string;
  name: string;
  description: string;
  imageId?: string | null;
  price: number | null;
  portionLabel: string | null;
  isAvailable: boolean;
  priceChoices: PublicMenuPriceChoice[];
  modifierGroups: PublicMenuModifierGroup[];
};
export type PublicMenuPriceChoice = {
  id: string;
  portionLabel: string;
  price: number;
  isAvailable: boolean;
};
export interface PublicOptionSection {
  id: string;
  name: string;
  parentId: string | null;
  priceDelta: number | null;
  sortOrder: number;
}
export type PublicMenuModifierGroup = {
  sections?: PublicOptionSection[];
  id: string;
  name: string;
  displayMode?: "buttons" | "picker";
  selectionType: "single" | "multiple";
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

export type PublicMenuResponse = {
  acceptsNewOrders: boolean;
  categories: PublicMenuCategoryResponse[];
};
export type PublicMenuCategoryResponse = {
  id: string;
  name: string;
  description: string;
  products: PublicMenuProduct[];
};
