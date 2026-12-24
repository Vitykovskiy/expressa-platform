import { ApiProperty } from "@nestjs/swagger";

export class OptionSectionDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) parentId!:
    string | null;
  @ApiProperty({ type: "integer", minimum: 0, nullable: true }) priceDelta!:
    number | null;
  @ApiProperty({ type: "integer", minimum: 0 }) sortOrder!: number;
}
export class OptionLeafDto {
  @ApiProperty({ type: String, format: "uuid", required: false }) id?: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) sectionId!:
    string | null;
  @ApiProperty({
    type: "integer",
    minimum: 0,
    nullable: true,
    description: "Null inherits the closest section price. Zero is free.",
  })
  priceDelta!: number | null;
  @ApiProperty({ type: "integer", minimum: 0 }) sortOrder!: number;
  @ApiProperty() isDefault!: boolean;
}
export class OptionTreeDto {
  @ApiProperty() required!: boolean;
  @ApiProperty({ type: () => OptionSectionDto, isArray: true })
  sections!: OptionSectionDto[];
  @ApiProperty({ type: () => OptionLeafDto, isArray: true })
  options!: OptionLeafDto[];
}
export class ProductOptionChangeDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() hidden!: boolean;
  @ApiProperty({ type: "integer", minimum: 0, nullable: true }) priceDelta!:
    number | null;
}
export class ProductOptionRuleDto {
  @ApiProperty({ format: "uuid" }) groupId!: string;
  @ApiProperty({
    type: "integer",
    minimum: 0,
    maximum: 2147483647,
    required: false,
    description:
      "Unique position within this product. Unranked groups follow in category and inclusion order. Omit for excluded groups.",
  })
  sortOrder?: number;
  @ApiProperty({ enum: ["include", "exclude", "inherit"] }) mode!:
    "include" | "exclude" | "inherit";
  @ApiProperty({ type: Boolean, nullable: true }) required!: boolean | null;
  @ApiProperty({ type: Boolean, nullable: true }) singleSelection!:
    boolean | null;
  @ApiProperty({ type: () => ProductOptionChangeDto, isArray: true })
  options!: ProductOptionChangeDto[];
}
