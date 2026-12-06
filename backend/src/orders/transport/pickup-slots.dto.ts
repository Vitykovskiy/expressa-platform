import { ApiProperty } from "@nestjs/swagger";
import {
  pickupSlotMinutes,
  serviceTimeZone,
} from "../../service-settings/domain/operating-settings.constants";

export class CustomerPickupSlotDto {
  @ApiProperty({ format: "date-time" }) startsAt!: string;
  @ApiProperty({ format: "date-time" }) endsAt!: string;
  @ApiProperty() available!: boolean;
}

export class CustomerPickupSlotsDto {
  @ApiProperty({
    format: "date",
    description: "Calendar date in Europe/Moscow.",
  })
  serviceDay!: string;
  @ApiProperty({ enum: [serviceTimeZone] }) timeZone!: typeof serviceTimeZone;
  @ApiProperty({ enum: [pickupSlotMinutes] })
  slotMinutes!: typeof pickupSlotMinutes;
  @ApiProperty() acceptsNewOrders!: boolean;
  @ApiProperty({ type: () => CustomerPickupSlotDto, isArray: true })
  slots!: CustomerPickupSlotDto[];
}
