import type {
  V3AdminPriceChoice,
  V3AdminProduct,
} from "../domain/product-admin.policy.types";
import type { CatalogV3ProductResponse } from "./catalog-products-v3.response.types";

export function catalogV3ProductResponse(
  product: V3AdminProduct,
): CatalogV3ProductResponse {
  const priceChoices: readonly V3AdminPriceChoice[] = product.priceChoices;

  return {
    id: product.id,
    imageId: product.imageId,
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    price: product.price,
    portionLabel: product.portionLabel,
    sortOrder: product.sortOrder,
    isActive: product.isActive,
    isAvailable: product.isAvailable,
    archivedAt: product.archivedAt,
    priceChoices: priceChoices.map((choice) => ({
      id: choice.id,
      productId: choice.productId,
      portionLabel: choice.portionLabel,
      price: choice.price,
      sortOrder: choice.sortOrder,
      isAvailable: choice.isAvailable,
      archivedAt: choice.archivedAt,
    })),
  };
}
