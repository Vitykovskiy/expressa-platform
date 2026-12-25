import type { MenuLists, ProductCategory } from "../catalog.mapper.types";
import type { OperationsReadFailure } from "../../../shared/ui/operations/OperationsScreenState.types";

export interface CatalogMenuProps extends MenuLists {
  readonly loading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly disabled: boolean;
}

export interface CategoryListProps {
  readonly categories: readonly ProductCategory[];
  readonly query: string;
  readonly disabled: boolean;
}

export interface CategoryListEmits {
  createProduct: [id: string];
  editCategory: [id: string];
  editProduct: [id: string];
  reorder: [categoryIds: readonly string[]];
}

export interface CatalogMenuEmits extends CategoryListEmits {
  createCategory: [];
  createGroup: [];
  editOptionGroup: [id: string];
  retry: [];
  scrollTop: [];
}

export interface CatalogGroupProps {
  readonly category: ProductCategory;
  readonly disabled: boolean;
}
