import { ApiProperty } from "@nestjs/swagger";
import {
  minuteTimePattern,
  pickupSlotMinutes,
  serviceTimeZone,
  slotCapacityMaximum,
  weekLength,
} from "../domain/operating-settings.constants";
import type {
  DailyHours,
  OperatingSettingsInput,
} from "../domain/operating-settings.types";
import type { OperatingSettingsResponse } from "./operating-settings.dto.types";

export class DailyHoursDto implements DailyHours {
  @ApiProperty({ pattern: minuteTimePattern.source, example: "09:00" })
  opensAt!: string;
  @ApiProperty({ pattern: minuteTimePattern.source, example: "20:00" })
  closesAt!: string;
}

export class OperatingSettingsInputDto implements OperatingSettingsInput {
  @ApiProperty({
    type: [DailyHoursDto],
    minItems: weekLength,
    maxItems: weekLength,
    description:
      "Один интервал на каждый день недели, от понедельника до воскресенья.",
  })
  weeklyHours!: DailyHoursDto[];

  @ApiProperty({ type: "integer", minimum: 1, maximum: slotCapacityMaximum })
  slotCapacity!: number;
}
// prettier-ignore
export class OperatingSettingsResponseDto
  extends OperatingSettingsInputDto
  implements OperatingSettingsResponse {
  @ApiProperty({ enum: [pickupSlotMinutes], type: "integer" })
  slotMinutes!: typeof pickupSlotMinutes;
  @ApiProperty({ enum: [serviceTimeZone] }) timeZone!: typeof serviceTimeZone;
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  updatedAt!: string | null;
}
