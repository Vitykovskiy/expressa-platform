import { ApiProperty } from "@nestjs/swagger";

export class V3AvailabilityDto {
  @ApiProperty() isAvailable!: boolean;
}

export class V3AvailabilityUpdateResponseDto {
  @ApiProperty({ enum: ["price_choice"] }) type!: "price_choice";
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() isAvailable!: boolean;
}
