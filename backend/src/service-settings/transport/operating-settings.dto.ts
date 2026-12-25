import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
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
import type {
  OrderReminderSettings,
  OrderReminderIntervals,
} from "../domain/order-reminders.types";

export class OrderReminderIntervalsDto implements OrderReminderIntervals {
  @ApiProperty({
    type: "integer",
    minimum: 30,
    maximum: 3600,
    example: 90,
    default: 90,
    description:
      "Повтор до подтверждения заказа, в секундах с оформления или предыдущего сигнала.",
  })
  repeatSeconds!: number;
  @ApiProperty({
    type: "integer",
    minimum: 30,
    maximum: 3600,
    example: 120,
    default: 120,
    description:
      "За сколько секунд до начала выбранного слота один раз напомнить о принятом заказе.",
  })
  pickupSeconds!: number;
}

export class OrderReminderSettingsDto implements OrderReminderSettings {
  @ApiProperty({
    deprecated: true,
    type: "integer",
    minimum: 30,
    maximum: 600,
    example: 30,
  })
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
  @ApiProperty({
    deprecated: true,
    type: "integer",
    minimum: 1,
    maximum: 30,
    example: 2,
  })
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
  @ApiProperty({
    deprecated: true,
    type: "integer",
    minimum: 1,
    maximum: 60,
    example: 2,
    description: "Для прежней админки. Секунды округлены вверх до целых минут.",
  })
  pickupMinutes!: number;
  @ApiProperty({
    required: false,
    type: "integer",
    minimum: 30,
    maximum: 3600,
    example: 120,
    default: 120,
    description: "Интервал до начала выбранного слота в секундах.",
  })
  pickupSeconds?: number;
  @ApiProperty({
    required: false,
    type: "integer",
    minimum: 30,
    maximum: 3600,
    example: 90,
    default: 90,
    description: "Интервал до подтверждения заказа в секундах.",
  })
  repeatSeconds?: number;
  @ApiProperty({
    required: false,
    enum: ["from", "every"],
    default: "from",
    deprecated: true,
    description: "Игнорируется при планировании напоминаний.",
  })
  criticalMode?: "from" | "every";
  @ApiProperty({
    required: false,
    type: "integer",
    minimum: 0,
    maximum: 999,
    default: 3,
    deprecated: true,
    description: "Игнорируется при планировании напоминаний.",
  })
  criticalNumber?: number;
  @ApiProperty({
    required: false,
    nullable: true,
    type: "integer",
    minimum: 1,
    maximum: 999,
    deprecated: true,
    description: "Лимит больше не применяется.",
  })
  maxReminders?: number | null;
}

export class DailyHoursDto implements DailyHours {
  @ApiProperty({ pattern: minuteTimePattern.source, example: "09:00" })
  opensAt!: string;
  @ApiProperty({ pattern: minuteTimePattern.source, example: "20:00" })
  closesAt!: string;
}

class OperatingSettingsFieldsDto {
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
@ApiExtraModels(OrderReminderIntervalsDto, OrderReminderSettingsDto)
export class OperatingSettingsInputDto
  extends OperatingSettingsFieldsDto
  implements OperatingSettingsInput {
  @ApiProperty({
    oneOf: [
      {
        type: "object",
        maxProperties: 2,
        allOf: [{ $ref: getSchemaPath(OrderReminderIntervalsDto) }],
      },
      { $ref: getSchemaPath(OrderReminderSettingsDto) },
    ],
    required: false,
    description: "При пропуске поля сохраняются текущие интервалы.",
  })
  orderReminders?: OrderReminderSettingsDto | OrderReminderIntervalsDto;
}
// prettier-ignore
export class OperatingSettingsResponseDto
  extends OperatingSettingsFieldsDto
  implements OperatingSettingsResponse {
  @ApiProperty({ type: OrderReminderSettingsDto, required: false })
  orderReminders?: OrderReminderSettingsDto;
  @ApiProperty({ enum: [pickupSlotMinutes], type: "integer" })
  slotMinutes!: typeof pickupSlotMinutes;
  @ApiProperty({ enum: [serviceTimeZone] }) timeZone!: typeof serviceTimeZone;
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  updatedAt!: string | null;
}
