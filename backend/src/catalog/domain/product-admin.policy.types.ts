import type { ProductOptionRule } from "./option-tree.types";

export type ProductAdminErrorCode =
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_ARCHIVED"
  | "PRODUCT_CATEGORY_NOT_FOUND"
  | "PRODUCT_POSITION_CONFLICT"
  | "PRODUCT_REORDER_INVALID"
  | "PRODUCT_INVALID";

export type PriceChoiceDetails = {
  id?: string;
  portionLabel: string;
  price: number;
  sortOrder: number;
  isAvailable: boolean;
};

export type V3ProductDetails = {
  optionRules?: ProductOptionRule[];
  categoryId: string;
  name: string;
  description: string;
  price: number | null;
  portionLabel: string | null;
  priceChoices: PriceChoiceDetails[];
  sortOrder: number;
  isActive: boolean;
  isAvailable: boolean;
};

export type V3AdminPriceChoice = Required<PriceChoiceDetails> & {
  productId: string;
  archivedAt: Date | null;
};
export type V3AdminProduct = V3ProductDetails & {
  id: string;
  imageId: string | null;
  archivedAt: Date | null;
  priceChoices: V3AdminPriceChoice[];
};
