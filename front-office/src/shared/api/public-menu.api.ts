import {
  isArrayOf,
  isInteger,
  isNonNegativeInt32,
  isRecord,
  isUuid,
} from "./client";
import type { ApiClient } from "./client";
import type { ApiRequestClient } from "./client.types";
import { publicMenuPath } from "./public-menu.api.constants";
import type {
  PublicMenu,
  PublicMenuApi,
  PublicMenuCategory,
  PublicMenuCategoryResponse,
  PublicMenuModifierOption,
  PublicMenuPriceChoice,
  PublicMenuProduct,
  PublicMenuResponse,
} from "./public-menu.api.types";

export type {
  PublicMenu,
  PublicMenuApi,
  PublicMenuCategory,
  PublicMenuProduct,
  PublicMenuModifierGroup,
} from "./public-menu.api.types";

export function createPublicMenuApi(client: ApiRequestClient): PublicMenuApi {
  return {
    async getMenu(): Promise<PublicMenu> {
      const response = await client.request(
        `${publicMenuPath}?optionLists=true`,
        isPublicMenuResponse,
        { expectedStatus: 200, method: "GET" },
      );

      return {
        acceptsNewOrders: response.acceptsNewOrders,
        categories: response.categories.map(toCategory),
      };
    },
  };
}

export function getPublicMenuImageUrl(
  client: ApiClient,
  imageId: string,
): string {
  return client.createUrl(`${publicMenuPath}/images/${imageId}`);
}

function isPublicMenuResponse(value: unknown): value is PublicMenuResponse {
  return (
    isRecord(value) &&
    typeof value.acceptsNewOrders === "boolean" &&
    isArrayOf(value.categories, isCategory)
  );
}

function isCategory(value: unknown): value is PublicMenuCategoryResponse {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    isArrayOf(value.products, isProduct)
  );
}

function isProduct(value: unknown): value is PublicMenuProduct {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.isAvailable === "boolean" &&
    (value.imageId === undefined ||
      value.imageId === null ||
      isUuid(value.imageId)) &&
    validModifierGroups(value.modifierGroups) &&
    validPricing(value)
  );
}

function validModifierGroups(value: unknown): boolean {
  if (!Array.isArray(value)) {
    return false;
  }

  const groupIds = new Set<string>();
  const optionIds = new Set<string>();

  return value.every((group) => validModifierGroup(group, groupIds, optionIds));
}

function validModifierGroup(
  value: unknown,
  groupIds: Set<string>,
  optionIds: Set<string>,
): boolean {
  if (
    !isRecord(value) ||
    !isUuid(value.id) ||
    groupIds.has(value.id) ||
    typeof value.name !== "string" ||
    (value.displayMode !== undefined &&
      value.displayMode !== "buttons" &&
      value.displayMode !== "picker") ||
    (value.selectionType !== "single" && value.selectionType !== "multiple") ||
    !isInteger(value.minSelect) ||
    !isInteger(value.maxSelect) ||
    value.minSelect < 0 ||
    value.maxSelect < value.minSelect ||
    (value.selectionType === "single" && value.maxSelect !== 1) ||
    !isArrayOf(value.options, isModifierOption)
  ) {
    return false;
  }

  const availableOptions = value.options.filter((option) => option.isAvailable);
  const defaultOptions = availableOptions.filter((option) => option.isDefault);

  if (
    availableOptions.length < value.minSelect ||
    (value.minSelect > 0 &&
      (defaultOptions.length < value.minSelect ||
        defaultOptions.length > value.maxSelect ||
        defaultOptions.some((option) => option.priceDelta !== 0)))
  ) {
    return false;
  }

  for (const option of value.options) {
    if (optionIds.has(option.id)) {
      return false;
    }

    optionIds.add(option.id);
  }

  groupIds.add(value.id);

  return true;
}

function isModifierOption(value: unknown): value is PublicMenuModifierOption {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.name === "string" &&
    isNonNegativeInt32(value.priceDelta) &&
    typeof value.isDefault === "boolean" &&
    typeof value.isAvailable === "boolean"
  );
}

function isChoice(value: unknown): value is PublicMenuPriceChoice {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.portionLabel === "string" &&
    isNonNegativeInt32(value.price) &&
    typeof value.isAvailable === "boolean"
  );
}

function validPricing(value: Record<string, unknown>): boolean {
  if (
    !nullablePrice(value.price) ||
    !nullableString(value.portionLabel) ||
    !isArrayOf(value.priceChoices, isChoice)
  ) {
    return false;
  }

  const choices = value.priceChoices;

  return choices.length === 0
    ? value.price !== null
    : value.price === null && value.portionLabel === null;
}

function toCategory(category: PublicMenuCategoryResponse): PublicMenuCategory {
  return { ...category, products: category.products.map(toProduct) };
}

function toProduct(product: PublicMenuProduct): PublicMenuProduct {
  return {
    ...product,
    priceChoices: product.priceChoices.map((choice) => ({ ...choice })),
    modifierGroups: product.modifierGroups.map((group) => ({
      ...group,
      options: group.options.map((option) => ({ ...option })),
    })),
  };
}

function nullablePrice(value: unknown): value is number | null {
  return value === null || isNonNegativeInt32(value);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
