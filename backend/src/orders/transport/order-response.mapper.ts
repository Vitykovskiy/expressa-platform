import { HttpException, HttpStatus } from "@nestjs/common";
import {
  OrderNotFoundError,
  OrderStageConflictError,
} from "../domain/order-lifecycle.errors";
import type { OrderEvent } from "../domain/order-lifecycle.types";
import type { OrderSnapshotItem } from "../domain/order.types";
import type { BackofficeOrderEventDto } from "./backoffice-orders.dto.types";
import type { OrderV3ItemDto } from "./order-v3.dto.types";

export function throwOrderCommandHttpError(error: unknown): never {
  if (
    error instanceof OrderNotFoundError ||
    error instanceof OrderStageConflictError
  ) {
    throw new HttpException(
      { code: error.code, message: error.message, details: null },
      error instanceof OrderNotFoundError
        ? HttpStatus.NOT_FOUND
        : HttpStatus.CONFLICT,
    );
  }

  throw error;
}

export function toOrderV3ItemDto(item: OrderSnapshotItem): OrderV3ItemDto {
  return {
    productId: item.productId,
    priceChoiceId: item.priceChoiceId,
    productName: item.productName,
    portionLabel: item.portionLabel,
    quantity: item.quantity,
    unitTotal: item.unitTotal,
    lineTotal: item.lineTotal,
    modifiers: item.modifiers.map((modifier) => ({ ...modifier })),
  };
}

export function toBackofficeOrderEventDto(
  event: OrderEvent,
): BackofficeOrderEventDto {
  return {
    actorId: event.actorId,
    actorName: event.actorName,
    occurredAt: event.occurredAt.toISOString(),
    from: event.from,
    to: event.to,
  };
}
