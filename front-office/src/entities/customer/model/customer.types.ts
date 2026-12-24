export type ConfiguredCartItemDraft = {
  productId: string;
  productName: string;
  priceChoiceId?: string;
  portionLabel: string | null;
  quantity: number;
  unitTotal: number;
  selectedModifierOptions: CartSelectedModifierOption[];
};

export type CartItem = ConfiguredCartItemDraft & { id: string };

export type CartSelectedModifierOption = {
  groupId: string;
  id: string;
  name: string;
  priceDelta: number;
};
