import { ApiProperty } from "@nestjs/swagger";
import { maximumPriceChoiceLabelLength } from "../domain/product-admin.policy.constants";

export class V3PriceChoiceDto {
  @ApiProperty({ required: false, format: "uuid" }) id?: string;
  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: maximumPriceChoiceLabelLength,
    example: "220 мл",
  })
  portionLabel!: string;
  @ApiProperty({ minimum: 0, maximum: 2_147_483_647, type: "integer" })
  price!: number;
  @ApiProperty({ minimum: 0, maximum: 2_147_483_647, type: "integer" })
  sortOrder!: number;
  @ApiProperty() isAvailable!: boolean;
}

export class V3ProductDto {
  @ApiProperty({ format: "uuid" }) categoryId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty({
    nullable: true,
    minimum: 0,
    maximum: 2_147_483_647,
    type: "integer",
  })
  price!: number | null;
  @ApiProperty({ nullable: true, type: String }) portionLabel!: string | null;
  @ApiProperty({
    type: () => V3PriceChoiceDto,
    isArray: true,
    description:
      "Empty for fixed pricing; one or more real choices when price is null.",
  })
  priceChoices!: V3PriceChoiceDto[];
  @ApiProperty({ minimum: 0, maximum: 2_147_483_647, type: "integer" })
  sortOrder!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() isAvailable!: boolean;
}

export class V3ProductResponseDto extends V3ProductDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true })
  imageId!: string | null;
}

export class V3ReorderProductsDto {
  @ApiProperty({ format: "uuid" }) categoryId!: string;
  @ApiProperty({ type: "string", format: "uuid", isArray: true })
  productIds!: string[];
}
