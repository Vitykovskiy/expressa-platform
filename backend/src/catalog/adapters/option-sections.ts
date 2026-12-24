import type { OptionSection } from "../domain/option-tree.types";
import {
  readString,
  readNullableString,
  readNonNegativeInteger,
  readNullableInteger,
  invalidCatalogRowField,
} from "./catalog-row";
import type { CatalogRow } from "./catalog-row.types";

export function readSections(row: CatalogRow): OptionSection[] | undefined {
  const sections = row.sections;

  if (sections == null) {
    return undefined;
  }

  if (!Array.isArray(sections)) {
    throw invalidCatalogRowField("sections");
  }

  return sections.map((value: unknown) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw invalidCatalogRowField("sections");
    }

    const record: CatalogRow = Object.fromEntries(Object.entries(value));

    return {
      id: readString(record, "id"),
      name: readString(record, "name"),
      parentId: readNullableString(record, "parentId"),
      sortOrder: readNonNegativeInteger(record, "sortOrder"),
      priceDelta: readNullableInteger(record, "priceDelta"),
    };
  });
}
