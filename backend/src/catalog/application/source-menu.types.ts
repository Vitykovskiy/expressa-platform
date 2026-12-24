import type {
  OptionTree,
  ProductOptionRule,
} from "../domain/option-tree.types";
import type { ModifierDisplayMode } from "../domain/catalog.types";
import type { CategoriesRepository } from "./categories.repository.types";
import type { CategoryModifiersRepository } from "./category-modifiers.repository.types";
import type { AdminCategory } from "../domain/category-admin.policy.types";

export type SourceActor = { actorId: string; requestId: string };
export type SourceCategoryWrite = {
  name: string;
  optionGroupIds?: string[];
};
export type SourceCategoryResult = {
  category: AdminCategory;
  modifierGroupIds: string[];
};
export type SourceCategoryRepositories = {
  categories: CategoriesRepository;
  associations: CategoryModifiersRepository;
};
export interface SourceCategoriesUnitOfWork {
  run<Result>(
    command: (repositories: SourceCategoryRepositories) => Promise<Result>,
    audit: (
      repositories: SourceCategoryRepositories,
      result: Result,
    ) => Promise<void>,
  ): Promise<Result>;
}
export type PrepareProductImage = (source: Buffer) => Promise<Buffer>;
export type SourceProductWrite = {
  optionRules?: ProductOptionRule[];
  categoryId: string;
  name: string;
  description?: string;
  /** Omission preserves the existing photo. Null explicitly removes it. */
  image?: Buffer | null;
  price: number | null;
  priceChoices: { id?: string; portionLabel: string; price: number }[];
};
export type SourceGroupWrite = {
  tree?: OptionTree;
  name: string;
  singleSelection: boolean;
  displayMode?: ModifierDisplayMode;
};
export type SourceOptionWrite = { name: string; priceDelta: number };
