import type { OptionTree, ProductRule } from "./option-tree.types";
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
  readonly tree: OptionTree;
  readonly name: string;
  readonly singleSelection: boolean;
  readonly displayMode: CatalogDisplayMode;
}

export interface CatalogProductWriteDto {
  readonly optionRules: readonly ProductRule[];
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
