import { modifierSelectionTypes } from "../domain/catalog.constants";
import type { CatalogModifierSelectionType } from "../domain/catalog.types";
import type { CatalogRow } from "./catalog-row.types";

export function readString(row: CatalogRow, key: string): string {
  const value = row[key];

  if (typeof value !== "string") {
    throw invalidCatalogRowField(key);
  }

  return value;
}

export function readBoolean(row: CatalogRow, key: string): boolean {
  const value = row[key];

  if (typeof value !== "boolean") {
    throw invalidCatalogRowField(key);
  }

  return value;
}

export function readInteger(row: CatalogRow, key: string): number {
  const value = row[key];

  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw invalidCatalogRowField(key);
  }

  return value;
}

export function readNonNegativeInteger(row: CatalogRow, key: string): number {
  const value = readInteger(row, key);

  if (value < 0) {
    throw invalidCatalogRowField(key);
  }

  return value;
}

export function readNullableInteger(
  row: CatalogRow,
  key: string,
): number | null {
  return row[key] === null ? null : readInteger(row, key);
}

export function readNullableString(
  row: CatalogRow,
  key: string,
): string | null {
  return row[key] === null ? null : readString(row, key);
}

export function readNullableDate(row: CatalogRow, key: string): Date | null {
  const value = row[key];

  if (value === null) {
    return null;
  }

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw invalidCatalogRowField(key);
  }

  return value;
}

export function readModifierDisplayMode(row: CatalogRow) {
  const mode = readString(row, "display_mode");

  if (mode !== "buttons" && mode !== "picker") {
    throw invalidCatalogRowField("display_mode");
  }

  return mode;
}

export function readModifierSelectionType(
  row: CatalogRow,
): CatalogModifierSelectionType {
  const value = readString(row, "selection_type");
  const selectionType = modifierSelectionTypes.find((type) => type === value);

  if (selectionType === undefined) {
    throw invalidCatalogRowField("selection_type");
  }

  return selectionType;
}

export function invalidCatalogRowField(key: string): Error {
  return new Error("Invalid PostgreSQL row field: " + key);
}
