import { ApiProperty } from "@nestjs/swagger";
import type { OrderAttention } from "../domain/order-reminders.types";

export class OrderAttentionDto implements OrderAttention {
  @ApiProperty({ format: "uuid" }) orderId!: string;
  @ApiProperty() number!: string;
  @ApiProperty({ enum: ["confirmation", "preparation", "pickup"] })
  reason!: OrderAttention["reason"];
  @ApiProperty({ type: "integer", minimum: 0 }) reminderNumber!: number;
  @ApiProperty({
    deprecated: true,
    description: "Для совместимости со старыми клиентами. Всегда false.",
  })
  critical!: boolean;
  @ApiProperty({ type: "integer", minimum: 0 }) waitMinutes!: number;
}
