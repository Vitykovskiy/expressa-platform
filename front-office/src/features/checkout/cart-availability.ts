import type { CartItem } from "@/entities/customer/model/customer.types";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";
import { isProductConfigurationValid } from "@/features/menu/product-configuration";

export function getUnavailableCartItemIds(
  items: readonly CartItem[],
  products: readonly PublicMenuProduct[],
): string[] {
  const productById = new Map(products.map((product) => [product.id, product]));

  return items
    .filter((item) => {
      const product = productById.get(item.productId);

      return product === undefined || !hasAvailableConfiguration(item, product);
    })
    .map((item) => item.id);
}

function hasAvailableConfiguration(
  item: CartItem,
  product: PublicMenuProduct,
): boolean {
  if (
    (product.priceChoices.length === 0) !==
    (item.selectedPriceChoice == null)
  ) {
    return false;
  }

  const selectedModifierGroups = product.modifierGroups.map((group) => ({
    groupId: group.id,
    optionIds: item.selectedModifierOptions
      .filter((option) => option.groupId === group.id)
      .map((option) => option.id),
  }));

  if (
    selectedModifierGroups.reduce(
      (total, group) => total + group.optionIds.length,
      0,
    ) !== item.selectedModifierOptions.length
  ) {
    return false;
  }

  return isProductConfigurationValid({
    product,
    quantity: item.quantity,
    selectedModifierGroups,
    selectedPriceChoiceId: item.selectedPriceChoice?.id ?? null,
  });
}
