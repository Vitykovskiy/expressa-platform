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

    if (problem === null) {
      return [];
    }

    const optionHint =
      problem === "options-required" && product
        ? describeMissingOptions(item, product)
        : null;

    return [{ itemId: item.id, problem, optionHint }];
  });
}

function describeMissingOptions(
  item: CartItem,
  product: PublicMenuProduct,
): string {
  const selected = new Set(item.selectedModifierOptions.map(({ id }) => id));
  const missing = product.modifierGroups.filter(
    (group) =>
      group.options.filter(
        (option) => option.isAvailable && selected.has(option.id),
      ).length < group.minSelect,
  );

  if (!missing.length) {
    return "Некоторые опции больше недоступны. Проверьте выбор.";
  }

  const names = missing.map((group) => `«${group.name}»`);

  return `Выберите ${new Intl.ListFormat("ru").format(names)}.`;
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
      (choice) => choice.isAvailable && choice.id === item.priceChoiceId,
    )
  ) {
    return "size-required";
  }

  if (
    (product.priceChoices.length === 0) !==
    (item.priceChoiceId === undefined)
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
