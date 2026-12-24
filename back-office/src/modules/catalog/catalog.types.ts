import type {
  OptionSection,
  OptionTree,
  ProductRule,
} from "./option-tree.types";
import type { AccessTokenSource } from "../../shared/api/request.types";
import type { CatalogPricedChoice } from "./catalog-pricing.types";

export interface CatalogCategory {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;
}

export interface CatalogChoice {
  readonly id: string;
  readonly portionLabel: string;
  readonly price: number;
  readonly sortOrder: number;
}

export interface CatalogProduct extends CatalogCategory {
  readonly portionLabel: string | null;
  readonly optionRules: readonly ProductRule[];
  readonly categoryId: string;
  readonly description: string;
  readonly imageId: string | null;
  readonly price: number | null;
  readonly priceChoices: readonly CatalogChoice[];
}

export interface CatalogOption {
  readonly isDefault: boolean;
  readonly sectionId: string | null;
  readonly inheritsPrice: boolean;
  readonly id: string;
  readonly groupId: string;
  readonly name: string;
  readonly priceDelta: number;
  readonly sortOrder: number;
}

export type CatalogDisplayMode = "buttons" | "picker";
export interface CatalogModifierGroup {
  readonly sections: readonly OptionSection[] | undefined;
  readonly displayMode: CatalogDisplayMode;
  readonly id: string;
  readonly name: string;
  readonly selectionType: "single" | "multiple";
  readonly minSelect: number;
  readonly maxSelect: number;
}

export interface CatalogAssociation {
  readonly categoryId: string;
  readonly groupId: string;
  readonly sortOrder: number;
}

export interface CatalogData {
  readonly categories: readonly CatalogCategory[];
  readonly products: readonly CatalogProduct[];
  readonly modifierGroups: readonly CatalogModifierGroup[];
  readonly modifierOptions: readonly CatalogOption[];
  readonly categoryModifierGroups: readonly CatalogAssociation[];
}

export interface CatalogContext {
  readonly identityId: string;
  readonly accessToken: AccessTokenSource;
}

export type CatalogTarget =
  | {
      readonly kind: "category" | "group" | "product" | "option";
      readonly id: string;
    }
  | {
      readonly kind:
        "new-category" | "new-group" | "new-product" | "new-option";
    };

export interface CatalogProductValues {
  readonly optionRules: readonly ProductRule[];
  readonly name: string;
  readonly categoryId: string;
  readonly description?: string;
  readonly image:
    | { readonly kind: "keep" | "remove" }
    | { readonly kind: "replace"; readonly file: File };
  readonly pricing:
    | { readonly kind: "fixed"; readonly amount: number }
    | {
        readonly kind: "choices";
        readonly choices: readonly CatalogPricedChoice[];
      };
}

export type CatalogCommand =
  | {
      readonly action: "save-category";
      readonly target: CatalogTarget & {
        readonly kind: "category" | "new-category";
      };
      readonly name: string;
      readonly association:
        | { readonly kind: "keep" }
        | { readonly kind: "replace"; readonly groupIds: readonly string[] };
    }
  | {
      readonly action: "save-group";
      readonly tree: OptionTree;
      readonly target: CatalogTarget & { readonly kind: "group" | "new-group" };
      readonly name: string;
      readonly singleSelection: boolean;
      readonly displayMode: CatalogDisplayMode;
    }
  | {
      readonly action: "save-product";
      readonly target: CatalogTarget & {
        readonly kind: "product" | "new-product";
      };
      readonly values: CatalogProductValues;
    }
  | {
      readonly action: "save-option";
      readonly target: CatalogTarget & {
        readonly kind: "option" | "new-option";
      };
      readonly groupId: string;
      readonly name: string;
      readonly amount: number;
    }
  | {
      readonly action: "archive";
      readonly target: CatalogTarget & {
        readonly kind: "category" | "group" | "product" | "option";
        readonly id: string;
      };
    };

export type CatalogReadOutcome =
  | { readonly kind: "loaded"; readonly data: CatalogData }
  | { readonly kind: "failed" | "cancelled" | "session-expired" };

export type CatalogWriteOutcome =
  | { readonly kind: "confirmed" | "failed" | "session-expired" }
  | { readonly kind: "rejected"; readonly message: string };

export interface CatalogItemIdentity {
  readonly kind: "product" | "option";
  readonly id: string;
}
