import { calculateCartLineTotal, getCartItemTotals } from "./cart-line-total";
import type {
  Addon,
  CartSelectedModifierOption,
  ConfiguredCartItemDraft,
} from "./customer.types";
import { minimumProductConfigurationQuantity } from "./product-configuration.constants";
import type { ProductConfiguration } from "./product-configuration.types";

export function getCartAddons(
  selected: readonly CartSelectedModifierOption[],
): Addon[] {
  return selected.map(({ id, name, priceDelta }) => ({
    id,
    name,
    priceRub: priceDelta,
  }));
}

export function setProductConfigurationQuantity(
  configuration: ProductConfiguration,
  quantity: number,
): ProductConfiguration {
  return isValidQuantity(quantity)
    ? { ...configuration, quantity }
    : configuration;
}

export function isProductConfigurationValid(
  configuration: ProductConfiguration,
): boolean {
  return (
    hasAvailableProductAndValidQuantity(configuration) &&
    getSelectedPrice(configuration) !== null &&
    getSelectedModifierOptions(configuration) !== null
  );
}

export function getProductConfigurationLineTotal(
  configuration: ProductConfiguration,
  mode: "complete" | "subtotal" = "complete",
): number | null {
  const selection = priceSelection(configuration, mode);

  return selection === null
    ? null
    : calculateCartLineTotal(selection.unitTotal, configuration.quantity);
}

export function toCartItemDraft(
  configuration: ProductConfiguration,
): ConfiguredCartItemDraft | null {
  if (!hasAvailableProductAndValidQuantity(configuration)) {
    return null;
  }

  const selection = priceSelection(configuration);

  if (selection === null) {
    return null;
  }

  const { product, quantity } = configuration;
  const { choice, selectedOptions, unitTotal } = selection;

  const draft = {
    productId: product.id,
    productName: product.name,
    addons: getCartAddons(selectedOptions),
    quantity,
    ...getCartItemTotals(unitTotal, quantity),
    selectedModifierOptions: selectedOptions,
  };

  if (choice === null) {
    return {
      ...draft,
      type: "OTHER",
      selectedPriceChoice: undefined,
      portionLabel: product.portionLabel,
      price: unitTotal,
    };
  }

  return {
    ...draft,
    type: "PRICED",
    selectedPriceChoice: {
      id: choice.id,
      portionLabel: choice.portionLabel,
      price: choice.price,
    },
    portionLabel: choice.portionLabel,
    price: unitTotal,
  };
}

function hasAvailableProductAndValidQuantity(
  configuration: ProductConfiguration,
): boolean {
  return (
    configuration.product.isAvailable && isValidQuantity(configuration.quantity)
  );
}

function isValidQuantity(quantity: number): boolean {
  return (
    Number.isInteger(quantity) &&
    quantity >= minimumProductConfigurationQuantity
  );
}

function priceSelection(
  configuration: ProductConfiguration,
  mode: "complete" | "subtotal" = "complete",
) {
  const price = getSelectedPrice(configuration);
  const selectedOptions = getSelectedModifierOptions(configuration, mode);

  if (price === null || selectedOptions === null) {
    return null;
  }

  return {
    choice: price.choice,
    selectedOptions,
    unitTotal: calculateUnitTotal(price.basePrice, selectedOptions),
  };
}

function getSelectedPrice(configuration: ProductConfiguration) {
  const choices = configuration.product.priceChoices;

  if (choices.length === 0) {
    const basePrice = configuration.product.price;

    return basePrice === null ? null : { basePrice, choice: null };
  }

  const choice = choices.find(
    (candidate) =>
      candidate.id === configuration.selectedPriceChoiceId &&
      candidate.isAvailable,
  );

  return choice === undefined ? null : { basePrice: choice.price, choice };
}

export function getSelectedOptionIds(
  configuration: ProductConfiguration,
  groupId: string,
): readonly string[] {
  return (
    configuration.selectedModifierGroups.find(
      (item) => item.groupId === groupId,
    )?.optionIds ?? []
  );
}

function getSelectedModifierOptions(
  configuration: ProductConfiguration,
  mode: "complete" | "subtotal" = "complete",
): CartSelectedModifierOption[] | null {
  const options: CartSelectedModifierOption[] = [];

  for (const group of configuration.product.modifierGroups) {
    const ids = getSelectedOptionIds(configuration, group.id);

    if (
      (mode === "complete" && ids.length < group.minSelect) ||
      ids.length > group.maxSelect ||
      new Set(ids).size !== ids.length
    ) {
      return null;
    }

    for (const id of ids) {
      const option = group.options.find(
        (candidate) => candidate.id === id && candidate.isAvailable,
      );

      if (!option) {
        return null;
      }

      options.push({
        groupId: group.id,
        id: option.id,
        name: option.name,
        priceDelta: option.priceDelta,
      });
    }
  }

  return options.sort((a, b) => a.id.localeCompare(b.id));
}

function calculateUnitTotal(
  basePrice: number,
  options: CartSelectedModifierOption[],
): number {
  return (
    basePrice + options.reduce((sum, option) => sum + option.priceDelta, 0)
  );
}
