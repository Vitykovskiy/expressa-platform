import { maximumPriceChoiceLabelLength } from "./product-admin.policy.constants";
import { isNonNegativeInt32 } from "./catalog-integer";
import type {
  PriceChoiceDetails,
  ProductAdminErrorCode,
  V3AdminPriceChoice,
  V3AdminProduct,
  V3ProductDetails,
} from "./product-admin.policy.types";
import type {
  CatalogValidationField,
  CatalogValidationFields,
} from "./catalog-validation.types";

export class ProductAdminError extends Error {
  readonly fields: readonly CatalogValidationField[];

  constructor(code: Exclude<ProductAdminErrorCode, "PRODUCT_INVALID">);
  constructor(code: "PRODUCT_INVALID", fields: CatalogValidationFields);
  constructor(
    readonly code: ProductAdminErrorCode,
    fields?: CatalogValidationFields,
  ) {
    super(code);
    this.fields = fields ?? [];
  }
}

export function assertCurrentV3Product(
  product: V3AdminProduct | null,
): V3AdminProduct {
  if (product === null) {
    throw new ProductAdminError("PRODUCT_NOT_FOUND");
  }

  if (product.archivedAt !== null) {
    throw new ProductAdminError("PRODUCT_ARCHIVED");
  }

  return product;
}

export function assertV3ProductPriceChoiceIds(
  currentChoices: readonly V3AdminPriceChoice[],
  requestedChoices: readonly PriceChoiceDetails[],
): void {
  const currentIds = new Set(
    currentChoices
      .filter((choice) => choice.archivedAt === null)
      .map((choice) => choice.id.toLowerCase()),
  );
  const requestedIds = new Set<string>();

  requestedChoices.forEach(({ id }, index) => {
    if (id === undefined) {
      return;
    }

    const choiceId = id.toLowerCase();

    if (!currentIds.has(choiceId) || requestedIds.has(choiceId)) {
      invalidV3(
        `priceChoices.${index}.id`,
        "Must identify a distinct current choice of this product",
      );
    }

    requestedIds.add(choiceId);
  });
}

export function assertFullV3ProductReorder(
  products: readonly V3AdminProduct[],
  productIds: readonly string[],
): void {
  const requestedIds = new Set(productIds);

  if (
    products.length !== productIds.length ||
    requestedIds.size !== productIds.length ||
    products.some((product) => !requestedIds.has(product.id))
  ) {
    invalidV3(
      "productIds",
      "Must contain every current category product exactly once",
    );
  }
}

export function assertV3ProductDetails(value: V3ProductDetails): void {
  if (value.name.trim() === "") {
    invalidV3("name", "Must be a non-empty string");
  }

  if (!isNonNegativeInt32(value.sortOrder)) {
    invalidV3("sortOrder", "Must be a non-negative int32");
  }

  if (value.priceChoices.length === 0) {
    if (!isNonNegativeInt32(value.price)) {
      invalidV3("price", "A single price is required");
    }

    if (
      value.portionLabel !== null &&
      normalizeLabel(value.portionLabel) === ""
    ) {
      invalidV3("portionLabel", "Must not be blank");
    }

    return;
  }

  if (value.price !== null || value.portionLabel !== null) {
    invalidV3(
      "priceChoices",
      "Choices must not have a direct price or portion label",
    );
  }

  const labels = new Set<string>();
  const orders = new Set<number>();

  value.priceChoices.forEach((choice, index) => {
    const label = normalizeLabel(choice.portionLabel);
    const labelPath = `priceChoices.${index}.portionLabel`;

    if (
      label === "" ||
      Array.from(label).length > maximumPriceChoiceLabelLength ||
      label.includes("\0")
    ) {
      invalidV3(
        labelPath,
        `Must be text between 1 and ${maximumPriceChoiceLabelLength} characters`,
      );
    }

    const labelKey = label.toLowerCase();

    if (labels.has(labelKey)) {
      invalidV3(labelPath, "Must be distinct within the product");
    }

    if (!isNonNegativeInt32(choice.price)) {
      invalidV3(`priceChoices.${index}.price`, "Must be a non-negative int32");
    }

    if (!isNonNegativeInt32(choice.sortOrder) || orders.has(choice.sortOrder)) {
      invalidV3(
        `priceChoices.${index}.sortOrder`,
        "Must be unique and non-negative",
      );
    }

    labels.add(labelKey);
    orders.add(choice.sortOrder);
  });
}

export function normalizeLabel(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function invalidV3(path: string, reason: string): never {
  throw new ProductAdminError("PRODUCT_INVALID", [{ path, reason }]);
}
