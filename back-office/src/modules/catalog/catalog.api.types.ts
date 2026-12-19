import type { CatalogDisplayMode } from "./catalog.types";

export interface CatalogCategoryCreateDto {
  readonly name: string;
  readonly optionGroupIds: readonly string[];
}

export interface CatalogCategoryUpdateDto {
  readonly name: string;
  readonly optionGroupIds?: readonly string[];
}

export interface CatalogGroupWriteDto {
  readonly name: string;
  readonly singleSelection: boolean;
  readonly displayMode: CatalogDisplayMode;
}

export interface CatalogProductWriteDto {
  readonly name: string;
  readonly categoryId: string;
  readonly description?: string;
  readonly removeImage?: boolean;
  readonly price: number | null;
  readonly priceChoices: readonly {
    readonly id?: string;
    readonly portionLabel: string;
    readonly price: number;
  }[];
}
