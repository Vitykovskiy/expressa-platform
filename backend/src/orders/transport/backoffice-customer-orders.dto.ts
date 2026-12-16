import { ApiProperty } from "@nestjs/swagger";
import { orderStages } from "../domain/order-lifecycle.constants";
import type { OrderStage } from "../domain/order-lifecycle.types";

export class BackofficeCustomerOrderItemDto {
  @ApiProperty() productName!: string;
  @ApiProperty({ type: "integer", minimum: 1 }) quantity!: number;
  @ApiProperty({ type: "integer", minimum: 0 }) lineTotal!: number;
}

export class BackofficeCustomerOrderDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() number!: string;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ enum: [...orderStages] }) stage!: OrderStage;
  @ApiProperty({ type: "integer", minimum: 0 }) total!: number;
  @ApiProperty() rejected!: boolean;
  @ApiProperty({ isArray: true, type: () => BackofficeCustomerOrderItemDto })
  items!: BackofficeCustomerOrderItemDto[];
}

export class BackofficeCustomerOrdersPageDto {
  @ApiProperty({ isArray: true, type: () => BackofficeCustomerOrderDto })
  orders!: BackofficeCustomerOrderDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
