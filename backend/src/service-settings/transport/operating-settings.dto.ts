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
import type { OrderReminderSettings } from "../domain/order-reminders.types";

export class OrderReminderSettingsDto implements OrderReminderSettings {
  @ApiProperty({ type: "integer", minimum: 30, maximum: 600, example: 30 })
  firstSeconds!: number;
  @ApiProperty({
    type: "integer",
    minimum: 60,
    maximum: 900,
    example: 90,
    deprecated: true,
    description: "Минимум через 30 секунд после первого напоминания.",
  })
  secondSeconds!: number;
  @ApiProperty({
    type: "integer",
    minimum: 90,
    maximum: 1800,
    example: 180,
    deprecated: true,
    description: "Минимум через 30 секунд после второго напоминания.",
  })
  criticalSeconds!: number;
  @ApiProperty({ type: "integer", minimum: 1, maximum: 30, example: 2 })
  checkMinutes!: number;
  @ApiProperty({
    type: "integer",
    minimum: 2,
    maximum: 60,
    example: 5,
    deprecated: true,
    description: "Больше checkMinutes.",
  })
  criticalMinutes!: number;
  @ApiProperty({ type: "integer", minimum: 1, maximum: 60, example: 5 })
  pickupMinutes!: number;
  @ApiProperty({
    required: false,
    type: "integer",
    minimum: 30,
    maximum: 3600,
    example: 60,
    description: "Интервал между напоминаниями в секундах.",
  })
  repeatSeconds?: number;
  @ApiProperty({
    required: false,
    enum: ["from", "every"],
    default: "from",
    description: "Критические с указанного номера или каждое N-е.",
  })
  criticalMode?: "from" | "every";
  @ApiProperty({
    required: false,
    type: "integer",
    minimum: 0,
    maximum: 999,
    default: 3,
    description: "0 отключает критические напоминания.",
  })
  criticalNumber?: number;
  @ApiProperty({
    required: false,
    nullable: true,
    type: "integer",
    minimum: 1,
    maximum: 999,
    description: "Лимит напоминаний за весь заказ. null снимает ограничение.",
  })
  maxReminders?: number | null;
}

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
  @ApiProperty({
    type: OrderReminderSettingsDto,
    required: false,
    description: "При пропуске поля сохраняются текущие интервалы.",
  })
  orderReminders?: OrderReminderSettingsDto;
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
