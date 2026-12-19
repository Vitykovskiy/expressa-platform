import { getSelectedOptionIds } from "@/entities/customer/model/product-configuration";
import { minimumProductConfigurationQuantity } from "@/entities/customer/model/product-configuration.constants";
import type { ProductConfiguration } from "@/entities/customer/model/product-configuration.types";
import type { PublicMenuProduct } from "@/shared/api/public-menu.api";

export { toCartItemDraft } from "@/entities/customer/model/product-configuration";

export function createProductConfiguration(
  product: PublicMenuProduct,
): ProductConfiguration {
  return {
    product,
    quantity: minimumProductConfigurationQuantity,
    selectedModifierGroups: product.modifierGroups.map((group) => ({
      groupId: group.id,
      optionIds:
        group.options[0]?.isAvailable &&
        !(
          group.minSelect === 0 &&
          (group.displayMode === "picker" || group.options.length === 1)
        )
          ? [group.options[0].id]
          : [],
    })),
    selectedPriceChoiceId:
      product.priceChoices.find((choice) => choice.isAvailable)?.id ?? null,
  };
}

export function selectProductConfigurationPriceChoice(
  configuration: ProductConfiguration,
  priceChoiceId: string,
): ProductConfiguration {
  const choice = configuration.product.priceChoices.find(
    (candidate) => candidate.id === priceChoiceId,
  );

  return choice?.isAvailable
    ? { ...configuration, selectedPriceChoiceId: choice.id }
    : configuration;
}

export function toggleProductConfigurationOption(
  configuration: ProductConfiguration,
  groupId: string,
  optionId: string,
): ProductConfiguration {
  const group = configuration.product.modifierGroups.find(
    (candidate) => candidate.id === groupId,
  );

  if (
    !group ||
    !group.options.some(
      (option) => option.id === optionId && option.isAvailable,
    )
  ) {
    return configuration;
  }

  const current = getSelectedOptionIds(configuration, groupId);
  const selected = current.includes(optionId);
  let next = current;

  if (group.selectionType === "single") {
    if (!selected) {
      next = [optionId];
    } else if (group.minSelect === 0) {
      next = [];
    }
  } else if (selected) {
    if (current.length > group.minSelect) {
      next = current.filter((id) => id !== optionId);
    }
  } else if (current.length < group.maxSelect) {
    next = [...current, optionId];
  }

  return {
    ...configuration,
    selectedModifierGroups: configuration.selectedModifierGroups.map((item) =>
      item.groupId === groupId ? { ...item, optionIds: next } : item,
    ),
  };
}
