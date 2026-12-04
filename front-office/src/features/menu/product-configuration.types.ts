import type { PublicMenuProduct } from "@/shared/api/public-menu.api";

export type ProductConfiguration = {
  product: PublicMenuProduct;
  quantity: number;
  selectedModifierGroups: ProductConfigurationModifierGroup[];
  selectedPriceChoiceId: string | null;
};

export type ProductConfigurationModifierGroup = {
  groupId: string;
  optionIds: readonly string[];
};
