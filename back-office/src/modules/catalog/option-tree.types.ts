export interface OptionSection {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly priceDelta: number | null;
  readonly sortOrder: number;
}
export interface OptionNode {
  readonly key: string;
  readonly id?: string;
  readonly kind: "section" | "option";
  readonly name: string;
  readonly parentId: string | null;
  readonly price: string;
  readonly isDefault: boolean;
}
export interface OptionTree {
  readonly required: boolean;
  readonly sections: readonly OptionSection[];
  readonly options: readonly {
    readonly id?: string;
    readonly name: string;
    readonly priceDelta: number | null;
    readonly isDefault: boolean;
    readonly sectionId: string | null;
    readonly sortOrder: number;
  }[];
}
export interface ProductRule {
  readonly groupId: string;
  readonly sortOrder: number | undefined;
  readonly mode: "include" | "exclude" | "inherit";
  readonly required: boolean | null;
  readonly singleSelection: boolean | null;
  readonly options: readonly {
    readonly id: string;
    readonly priceDelta: number | null;
    readonly hidden: boolean;
  }[];
}
