import { maximumCatalogInt32 } from "./catalog.constants";

export function isNonNegativeInt32(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= maximumCatalogInt32
  );
}
