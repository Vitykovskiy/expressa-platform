import type {
  V3PriceChoiceDto,
  V3ProductResponseDto,
} from "./catalog-products-v3.dto";

export type CatalogV3ProductResponse = Omit<
  V3ProductResponseDto,
  "priceChoices"
> & {
  archivedAt: Date | null;
  priceChoices: Array<
    V3PriceChoiceDto & {
      id: string;
      productId: string;
      archivedAt: Date | null;
    }
  >;
};
