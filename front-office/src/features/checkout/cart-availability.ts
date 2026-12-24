import {
  cartSelection,
  selectionConfiguration,
} from "@/entities/customer/model/cart-selection";
import type { CartItem } from "@/entities/customer/model/customer.types";
import { isProductConfigurationValid } from "@/entities/customer/model/product-configuration";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";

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
): "unavailable" | "options-required" | "size-required" | null {
  if (!product.isAvailable) {
    return "unavailable";
  }

  if (
    product.priceChoices.some((choice) => choice.isAvailable) &&
    !product.priceChoices.some(
      (choice) =>
        choice.isAvailable && choice.id === item.selectedPriceChoice?.id,
    )
  ) {
    return "size-required";
  }

  if (
    (product.priceChoices.length === 0) !==
    (item.selectedPriceChoice == null)
  ) {
    return "unavailable";
  }

  const configuration = selectionConfiguration(cartSelection(item), product);
  const { selectedModifierGroups } = configuration;

  if (
    selectedModifierGroups.reduce(
      (total, group) => total + group.optionIds.length,
      0,
    ) !== item.selectedModifierOptions.length
  ) {
    return "options-required";
  }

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
