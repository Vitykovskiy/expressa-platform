import type {
  CatalogV3Candidates,
  CatalogModifierGroupCandidate,
  CatalogModifierOptionCandidate,
} from "../domain/catalog.types";

export interface PublicMenuRepository {
  findV3Candidates(): Promise<PublicMenuV3Candidates>;
  findImage(imageId: string): Promise<Buffer | null>;
}

export type PublicMenuV3Candidates = Pick<
  CatalogV3Candidates,
  "categories" | "products" | "priceChoices"
> & {
  modifierGroups: Array<CatalogModifierGroupCandidate & { productId: string }>;
  modifierOptions: Array<
    CatalogModifierOptionCandidate & { productId: string }
  >;
  acceptsNewOrders: boolean;
};
