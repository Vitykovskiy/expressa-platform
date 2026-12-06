import { calculateCartLineTotal } from "./cart-line-total";
import type {
  CartSelectedModifierOption,
  ConfiguredCartItemDraft,
} from "./customer.types";
import { minimumProductConfigurationQuantity } from "./product-configuration.constants";
import type { ProductConfiguration } from "./product-configuration.types";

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
): number | null {
  const price = getSelectedPrice(configuration);
  const options = getSelectedModifierOptions(configuration);

  if (price === null || options === null) {
    return null;
  }

  const unitTotal = calculateUnitTotal(price.basePrice, options);

  return calculateCartLineTotal(unitTotal, configuration.quantity);
}

export function toCartItemDraft(
  configuration: ProductConfiguration,
): ConfiguredCartItemDraft | null {
  if (!hasAvailableProductAndValidQuantity(configuration)) {
    return null;
  }

  const price = getSelectedPrice(configuration);
  const selectedOptions = getSelectedModifierOptions(configuration);

  if (price === null || selectedOptions === null) {
    return null;
  }

  const { product, quantity } = configuration;
  const { choice, basePrice } = price;
  const unitTotal = calculateUnitTotal(basePrice, selectedOptions);
  const lineTotal = calculateCartLineTotal(unitTotal, quantity);

  const draft = {
    productId: product.id,
    productName: product.name,
    addons: selectedOptions.map((option) => ({
      id: option.id,
      name: option.name,
      priceRub: option.priceDelta,
    })),
    quantity,
    lineTotalRub: lineTotal,
    unitTotal,
    lineTotal,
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
): CartSelectedModifierOption[] | null {
  const options: CartSelectedModifierOption[] = [];

  for (const group of configuration.product.modifierGroups) {
    const ids = getSelectedOptionIds(configuration, group.id);

    if (
      ids.length < group.minSelect ||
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
