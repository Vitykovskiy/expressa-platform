import type { CatalogV3Candidates } from "../domain/catalog.types";

export interface PublicMenuRepository {
  findV3Candidates(): Promise<PublicMenuV3Candidates>;
  findImage(imageId: string): Promise<Buffer | null>;
}

export type PublicMenuV3Candidates = CatalogV3Candidates & {
  acceptsNewOrders: boolean;
};
