import { readSections } from "./option-sections";
import type { AvailabilityPriceChoiceCandidate } from "../application/admin-catalog.repository.types";
import type {
  CatalogCategoryCandidate,
  CatalogCategoryModifierGroupCandidate,
  CatalogModifierGroupCandidate,
  CatalogModifierOptionCandidate,
  CatalogProductCandidate,
  CatalogV3Candidates,
  CatalogV3ProductCandidate,
} from "../domain/catalog.types";
import {
  readBoolean,
  readInteger,
  readModifierDisplayMode,
  readModifierSelectionType,
  readNonNegativeInteger,
  readNullableDate,
  readNullableInteger,
  readNullableString,
  readString,
} from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export function parseCategory(row: CatalogRow): CatalogCategoryCandidate {
  return {
    id: readString(row, "id"),
    name: readString(row, "name"),
    description: readString(row, "description"),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
    isActive: readBoolean(row, "is_active"),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}

export function parseProduct(row: CatalogRow): CatalogProductCandidate {
  return {
    id: readString(row, "id"),
    categoryId: readString(row, "category_id"),
    name: readString(row, "name"),
    description: readString(row, "description"),
    price: readNullableInteger(row, "price"),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
    isActive: readBoolean(row, "is_active"),
    isAvailable: readBoolean(row, "is_available"),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}

export function parseAvailabilityPriceChoice(
  row: CatalogRow,
): AvailabilityPriceChoiceCandidate {
  return {
    id: readString(row, "id"),
    productId: readString(row, "product_id"),
    portionLabel: readString(row, "portion_label"),
    price: readNonNegativeInteger(row, "price"),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
    isAvailable: readBoolean(row, "is_available"),
  };
}

export function parseV3Product(row: CatalogRow): CatalogV3ProductCandidate {
  return {
    ...parseProduct(row),
    imageId: readNullableString(row, "image_id"),
    portionLabel: readNullableString(row, "portion_label"),
  };
}

export function parseModifierGroup(
  row: CatalogRow,
): CatalogModifierGroupCandidate {
  return {
    id: readString(row, "id"),
    name: readString(row, "name"),
    displayMode: readModifierDisplayMode(row),
    sections: readSections(row),
    ...(row.product_id == null
      ? {}
      : { productId: readString(row, "product_id") }),
    selectionType: readModifierSelectionType(row),
    minSelect: readNonNegativeInteger(row, "min_select"),
    maxSelect: readNonNegativeInteger(row, "max_select"),
    isActive: readBoolean(row, "is_active"),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}

export function parseModifierOption(
  row: CatalogRow,
): CatalogModifierOptionCandidate {
  return {
    id: readString(row, "id"),
    groupId: readString(row, "group_id"),
    name: readString(row, "name"),
    priceDelta: readInteger(row, "price_delta"),
    sectionId: row.section_id == null ? null : readString(row, "section_id"),
    inheritsPrice: row.inherits_price === true,
    ...(row.product_id == null
      ? {}
      : { productId: readString(row, "product_id") }),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
    isDefault: readBoolean(row, "is_default"),
    isAvailable: readBoolean(row, "is_available"),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}

export function parseCategoryModifierGroup(
  row: CatalogRow,
): CatalogCategoryModifierGroupCandidate {
  return {
    ...(row.product_id == null
      ? {}
      : { productId: readString(row, "product_id") }),
    categoryId: readString(row, "category_id"),
    groupId: readString(row, "group_id"),
    sortOrder: readNonNegativeInteger(row, "sort_order"),
  };
}

export function parseV3PriceChoice(
  row: CatalogRow,
): CatalogV3Candidates["priceChoices"][number] {
  return {
    ...parseAvailabilityPriceChoice(row),
    archivedAt: readNullableDate(row, "archived_at"),
  };
}
