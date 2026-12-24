import type { MenuLists, ProductCategory } from "../catalog.mapper.types";
import type { OperationsReadFailure } from "../../../shared/ui/operations/OperationsScreenState.types";
import type { CatalogItemIdentity } from "../catalog.types";

export interface CatalogMenuProps extends MenuLists {
  readonly loading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly disabled: boolean;
}

export interface CatalogMenuEmits {
  createCategory: [];
  createGroup: [];
  createProduct: [id: string];
  editCategory: [id: string];
  editOptionGroup: [id: string];
  editProduct: [target: CatalogItemIdentity];
  retry: [];
  scrollTop: [];
}

export interface CatalogGroupProps {
  readonly category: ProductCategory;
  readonly anchor: string;
  readonly disabled: boolean;
}
