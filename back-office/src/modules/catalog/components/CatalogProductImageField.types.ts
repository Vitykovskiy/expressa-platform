import type { CatalogProductDraft } from "../catalog-editor.types";

export interface CatalogProductImageFieldProps {
  readonly open: boolean;
  readonly image: CatalogProductDraft["image"];
  readonly pending: boolean;
  readonly readImage: (
    imageId: string,
    signal: AbortSignal,
  ) => Promise<Blob | null>;
}

export interface CatalogProductImageFieldEmits {
  "update:image": [image: CatalogProductDraft["image"]];
  "update:checking": [checking: boolean];
}
