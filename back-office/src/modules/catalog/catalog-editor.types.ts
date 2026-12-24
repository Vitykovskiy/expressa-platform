import type { OptionNode, ProductRule } from "./option-tree.types";
import type {
  CatalogCommand,
  CatalogTarget,
  CatalogDisplayMode,
} from "./catalog.types";
import type { CatalogChoiceDraft } from "./catalog-pricing.types";

export interface CatalogCategoryDraft {
  readonly required: boolean;
  readonly nodes: readonly OptionNode[];
  readonly name: string;
  readonly isOptionGroup: boolean;
  /** Порядок выбора участвует в атомарном сохранении связей категории. */
  readonly optionGroupIds: readonly string[];
  readonly singleSelection: boolean;
  readonly displayMode: CatalogDisplayMode;
}

export interface CatalogProductDraft {
  readonly optionRules: readonly ProductRule[];
  readonly categoryId: string;
  readonly name: string;
  readonly description: string;
  readonly image: string | File | null;
  readonly hasSizes: boolean;
  /** Обе ценовые ветки сохраняют ввод при переключении видимого режима. */
  readonly price: string;
  readonly choices: readonly CatalogChoiceDraft[];
}

export type CatalogEditor =
  | {
      readonly kind: "category";
      readonly target: CatalogTarget;
      readonly draft: CatalogCategoryDraft;
      readonly initialDraft: CatalogCategoryDraft;
      readonly summary: string | null;
    }
  | {
      readonly kind: "product";
      readonly target: CatalogTarget;
      readonly draft: CatalogProductDraft;
      readonly initialDraft: CatalogProductDraft;
      readonly summary: string | null;
    };

export interface CatalogConfirmation {
  readonly version: number;
  readonly readRevision: number;
  readonly command: CatalogCommand | "discard";
  readonly title: string;
  readonly description: string;
}
