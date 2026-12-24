import type { CatalogData } from "../catalog.types";
import type {
  CatalogCategoryDraft,
  CatalogProductDraft,
} from "../catalog-editor.types";
import type { CatalogSelectOption } from "./CatalogSelect.types";

export interface CatalogDialogState {
  readonly open: boolean;
  readonly mode: "create" | "edit";
  readonly summary: string | null;
  readonly pending: boolean;
  readonly canSave: boolean;
}

export interface CatalogCategoryDialogProps extends CatalogDialogState {
  readonly draft: CatalogCategoryDraft;
  readonly options: readonly CatalogSelectOption[];
}

export interface CatalogCategoryDialogEmits {
  "update:draft": [draft: CatalogCategoryDraft];
  save: [];
  delete: [];
  close: [];
}

export interface CatalogProductDialogProps extends CatalogDialogState {
  readonly catalog: CatalogData | null;
  readonly isOption: boolean;
  readonly readImage: (
    imageId: string,
    signal: AbortSignal,
  ) => Promise<Blob | null>;
  readonly draft: CatalogProductDraft;
  readonly categories: readonly CatalogSelectOption[];
}

export interface CatalogProductDialogEmits {
  "update:draft": [draft: CatalogProductDraft];
  save: [];
  delete: [];
  close: [];
}

export interface CatalogDialogHeaderProps {
  readonly title: string;
  readonly titleId: string;
  readonly summary: string | null;
  readonly editing: boolean;
  readonly pending: boolean;
  readonly deleteLabel: string;
}

export interface CatalogDialogHeaderEmits {
  delete: [];
}
