import { orderStages } from "../domain/order-lifecycle.constants";
import type { OrderStage } from "../domain/order-lifecycle.types";
import type { OrderRow } from "./order-row.types";

export function readString(row: OrderRow, key: string): string {
  const value = row[key];

  if (typeof value !== "string") {
    throw invalidOrderRowField(key);
  }

  return value;
}

export function readNullableString(row: OrderRow, key: string): string | null {
  return row[key] === null ? null : readString(row, key);
}

export function readInteger(row: OrderRow, key: string): number {
  const value = row[key];

  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw invalidOrderRowField(key);
  }

  return value;
}

export function readPositiveInteger(row: OrderRow, key: string): number {
  const value = readInteger(row, key);

  if (value < 1) {
    throw invalidOrderRowField(key);
  }

  return value;
}

export function readNonNegativeInteger(row: OrderRow, key: string): number {
  const value = readInteger(row, key);

  if (value < 0) {
    throw invalidOrderRowField(key);
  }

  return value;
}

export function readOrderStage(row: OrderRow, key: string): OrderStage {
  const value = readString(row, key);
  const stage = orderStages.find((candidate) => candidate === value);

  if (stage === undefined) {
    throw invalidOrderRowField(key);
  }

  return stage;
}

export function invalidOrderRowField(key: string): Error {
  return new Error("Invalid PostgreSQL row field: " + key);
}
