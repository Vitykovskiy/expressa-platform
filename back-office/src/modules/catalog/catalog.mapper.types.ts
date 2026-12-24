export interface ProductLine {
  readonly id: string;
  readonly name: string;
  readonly prices: readonly {
    readonly id: string;
    readonly size: string | null;
    readonly amount: string | null;
  }[];
}

export interface ProductCategory {
  readonly id: string;
  readonly name: string;
  readonly products: readonly ProductLine[];
}

export interface OptionCategory {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

export interface MenuLists {
  readonly categories: readonly ProductCategory[];
  readonly optionGroups: readonly OptionCategory[];
}
