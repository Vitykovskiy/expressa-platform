export const productAdminErrorCodes = [
  "PRODUCT_NOT_FOUND",
  "PRODUCT_ARCHIVED",
  "PRODUCT_CATEGORY_NOT_FOUND",
  "PRODUCT_POSITION_CONFLICT",
  "PRODUCT_REORDER_INVALID",
  "PRODUCT_INVALID",
] as const;

export const maximumProductSortOrder = 2_147_483_647;

export const productSizeLabels = ["S", "M", "L"] as const;
