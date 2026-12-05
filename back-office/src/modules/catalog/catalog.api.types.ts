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
}

export interface CatalogProductWriteDto {
  readonly name: string;
  readonly categoryId: string;
  readonly description?: string;
  readonly price: number | null;
  readonly priceChoices: readonly {
    readonly id?: string;
    readonly portionLabel: string;
    readonly price: number;
  }[];
}
