import type { OperationsReadFailure } from "../../../shared/ui/operations/OperationsScreenState.types";
import type { CatalogItemIdentity, CatalogListGroup } from "../catalog.types";

export interface CatalogMenuProps {
  readonly categories: readonly CatalogListGroup[];
  readonly optionGroups: readonly CatalogListGroup[];
  readonly summary: string;
  readonly loading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly disabled: boolean;
}

export interface CatalogMenuEmits {
  createCategory: [];
  createProduct: [];
  editCategory: [id: string];
  editOptionGroup: [id: string];
  editProduct: [target: CatalogItemIdentity];
  retry: [];
}

export interface CatalogGroupProps {
  readonly group: CatalogListGroup;
  readonly disabled: boolean;
}

export interface CatalogGroupEmits {
  edit: [id: string];
  editItem: [target: CatalogItemIdentity];
}
