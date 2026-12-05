export interface CatalogChoiceDraft {
  /** Локальный ключ строки сохраняется и до появления серверного ID. */
  readonly key: string;
  readonly id: string | null;
  readonly label: string;
  /** Пустую цену и явный "0" различает общий catalog-pricing. */
  readonly price: string;
}

export interface CatalogPricedChoice {
  readonly id: string | null;
  readonly label: string;
  readonly amount: number;
}
