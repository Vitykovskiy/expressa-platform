import type { CartItem } from "@/entities/customer/model/customer.types";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";
import { isProductConfigurationValid } from "@/features/menu/product-configuration";

export function getUnavailableCartItemIds(
  items: readonly CartItem[],
  products: readonly PublicMenuProduct[],
): string[] {
  return getCartConfigurationProblems(items, products).map(
    ({ itemId }) => itemId,
  );
}

export function getCartConfigurationProblems(
  items: readonly CartItem[],
  products: readonly PublicMenuProduct[],
) {
  const productById = new Map(products.map((product) => [product.id, product]));

  return items.flatMap((item) => {
    const product = productById.get(item.productId);
    const problem =
      product === undefined
        ? "unavailable"
        : getConfigurationProblem(item, product);

    return problem === null ? [] : [{ itemId: item.id, problem }];
  });
}

function getConfigurationProblem(
  item: CartItem,
  product: PublicMenuProduct,
): "unavailable" | "options-required" | null {
  if (
    (product.priceChoices.length === 0) !==
    (item.selectedPriceChoice == null)
  ) {
    return "unavailable";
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
    return "unavailable";
  }

  const configuration = {
    product,
    quantity: item.quantity,
    selectedModifierGroups,
    selectedPriceChoiceId: item.selectedPriceChoice?.id ?? null,
  };

  if (isProductConfigurationValid(configuration)) {
    return null;
  }

  // Проверяем, поможет ли редактор, без изменения сохранённого выбора.
  const withRequiredOptions = selectedModifierGroups.map((selection, index) => {
    const group = product.modifierGroups[index]!;

    return selection.optionIds.length === 0 && group.minSelect > 0
      ? {
          ...selection,
          optionIds: group.options
            .filter((option) => option.isAvailable)
            .slice(0, group.minSelect)
            .map((option) => option.id),
        }
      : selection;
  });

  return isProductConfigurationValid({
    ...configuration,
    selectedModifierGroups: withRequiredOptions,
  })
    ? "options-required"
    : "unavailable";
}
