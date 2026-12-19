import type { OrderMetadata } from "../domain/order-metadata.types";
import type { OrderMetadataDto } from "./order-metadata.dto.types";

export function toOrderMetadataDto(order: OrderMetadata): OrderMetadataDto {
  return {
    comment: order.comment ?? null,
    pickupSlot:
      order.pickupSlot === null
        ? null
        : {
            startsAt: order.pickupSlot.startsAt.toISOString(),
            endsAt: order.pickupSlot.endsAt.toISOString(),
          },
    rejection:
      order.rejection === null
        ? null
        : { ...order.rejection, at: order.rejection.at.toISOString() },
  };
}
