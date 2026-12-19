import {
  PickupSlotResponseDto,
  OrderRejectionResponseDto,
} from "./order-metadata.dto";
import { ApiProperty } from "@nestjs/swagger";
import type {
  CustomerActiveOrderCountDto,
  CustomerOrderV3Dto,
  CustomerOrdersV3PageDto,
  OrderV3Dto,
  OrderV3ItemDto,
  OrderV3ModifierDto,
} from "./order-v3.dto.types";

export class CustomerActiveOrderCountResponseDto implements CustomerActiveOrderCountDto {
  @ApiProperty({ type: "integer", minimum: 0 })
  count!: number;
}

export class OrderV3ModifierResponseDto implements OrderV3ModifierDto {
  @ApiProperty() modifierOptionId!: string;
  @ApiProperty() modifierName!: string;
  @ApiProperty() priceDelta!: number;
}
export class OrderV3ItemResponseDto implements OrderV3ItemDto {
  @ApiProperty() productId!: string;
  @ApiProperty({ nullable: true, type: String }) priceChoiceId!: string | null;
  @ApiProperty() productName!: string;
  @ApiProperty({ nullable: true, type: String }) portionLabel!: string | null;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitTotal!: number;
  @ApiProperty() lineTotal!: number;
  @ApiProperty({ isArray: true, type: () => OrderV3ModifierResponseDto })
  modifiers!: OrderV3ModifierDto[];
}
export class OrderV3ResponseDto implements OrderV3Dto {
  @ApiProperty() id!: string;
  @ApiProperty() number!: string;
  @ApiProperty({ nullable: true, type: String }) comment!: string | null;
  @ApiProperty() stage!: string;
  @ApiProperty({
    nullable: true,
    type: () => PickupSlotResponseDto,
  })
  pickupSlot!: PickupSlotResponseDto | null;
  @ApiProperty({
    nullable: true,
    description:
      "Terminal cancellation metadata before ISSUED. Null when not cancelled.",
    type: () => OrderRejectionResponseDto,
  })
  rejection!: OrderRejectionResponseDto | null;
  @ApiProperty() total!: number;
  @ApiProperty({ isArray: true, type: () => OrderV3ItemResponseDto })
  items!: OrderV3ItemDto[];
}
// prettier-ignore
export class CustomerOrderV3ResponseDto
  extends OrderV3ResponseDto
  implements CustomerOrderV3Dto {
  @ApiProperty() createdAt!: string;
}
export class CustomerOrdersV3PageResponseDto implements CustomerOrdersV3PageDto {
  @ApiProperty({ isArray: true, type: () => CustomerOrderV3ResponseDto })
  orders!: CustomerOrderV3Dto[];
  @ApiProperty({ nullable: true, type: String }) nextCursor!: string | null;
}
