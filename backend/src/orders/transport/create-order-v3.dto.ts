import { ApiProperty } from "@nestjs/swagger";
import {
  minimumOrderItemQuantity,
  maximumOrderItemQuantity,
  maximumOrderCommentLength,
} from "../domain/order.constants";
import type {
  CreateOrderV3Body,
  CreateOrderV3Item,
} from "./create-order-v3.dto.types";

export class CreateOrderV3ItemDto implements CreateOrderV3Item {
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ format: "uuid", required: false }) priceChoiceId?: string;
  @ApiProperty({
    type: "string",
    format: "uuid",
    isArray: true,
    uniqueItems: true,
  })
  modifierOptionIds!: string[];
  @ApiProperty({
    minimum: minimumOrderItemQuantity,
    maximum: maximumOrderItemQuantity,
    type: "integer",
  })
  quantity!: number;
}

export class CreateOrderV3Dto implements CreateOrderV3Body {
  @ApiProperty({
    required: false,
    maxLength: maximumOrderCommentLength,
    description:
      "Комментарий ко всему заказу. Пробельная строка равна отсутствию комментария.",
  })
  comment?: string;
  @ApiProperty({
    type: "string",
    format: "date-time",
    required: false,
    description:
      "Exact canonical UTC pickup start; omission selects nearest available.",
  })
  pickupSlotStart?: string;
  @ApiProperty({ minimum: 0, type: "integer" }) expectedTotal!: number;
  @ApiProperty({ type: () => CreateOrderV3ItemDto, isArray: true, minItems: 1 })
  items!: CreateOrderV3ItemDto[];
}
