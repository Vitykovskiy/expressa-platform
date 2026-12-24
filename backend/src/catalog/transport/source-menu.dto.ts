import { OptionTreeDto, ProductOptionRuleDto } from "./option-tree.dto";
import { ApiProperty } from "@nestjs/swagger";
import { maximumPriceChoiceLabelLength } from "../domain/product-admin.policy.constants";
import { AdminV3CategoryDto } from "./admin-catalog-v3.dto";

export class SourceNameDto {
  @ApiProperty({ minLength: 1 }) name!: string;
}
export class SourceCategoryCreateDto extends SourceNameDto {
  @ApiProperty({
    type: String,
    format: "uuid",
    isArray: true,
    uniqueItems: true,
  })
  optionGroupIds!: string[];
}
export class SourceCategoryUpdateDto extends SourceNameDto {
  @ApiProperty({
    type: String,
    format: "uuid",
    isArray: true,
    uniqueItems: true,
    required: false,
  })
  optionGroupIds?: string[];
}
export class SourceCategoryResponseDto {
  @ApiProperty({ type: () => AdminV3CategoryDto })
  category!: AdminV3CategoryDto;
  @ApiProperty({ type: String, format: "uuid", isArray: true })
  modifierGroupIds!: string[];
}
export class SourceOptionDto extends SourceNameDto {
  @ApiProperty({ type: "integer", minimum: 0, maximum: 2_147_483_647 })
  priceDelta!: number;
}
export class SourceGroupDto extends SourceNameDto {
  @ApiProperty({ type: () => OptionTreeDto, required: false })
  tree?: OptionTreeDto;
  @ApiProperty({ type: Boolean }) singleSelection!: boolean;
  @ApiProperty({ enum: ["buttons", "picker"], required: false }) displayMode?:
    "buttons" | "picker";
}
export class SourcePriceChoiceDto {
  @ApiProperty({ type: String, format: "uuid", required: false }) id?: string;
  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: maximumPriceChoiceLabelLength,
    example: "220 мл",
  })
  portionLabel!: string;
  @ApiProperty({ type: "integer", minimum: 0, maximum: 2_147_483_647 })
  price!: number;
}
export class SourceProductDto extends SourceNameDto {
  @ApiProperty({
    type: () => ProductOptionRuleDto,
    isArray: true,
    required: false,
  })
  optionRules?: ProductOptionRuleDto[];
  @ApiProperty({ format: "uuid" }) categoryId!: string;
  @ApiProperty({
    type: String,
    required: false,
    pattern: "^[^\\u0000]*$",
    description:
      "Plain text stored verbatim. Empty clears it. If omitted, create starts empty and update keeps the current description.",
  })
  description?: string;
  @ApiProperty({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: 2_147_483_647,
  })
  price!: number | null;
  @ApiProperty({
    type: () => SourcePriceChoiceDto,
    isArray: true,
    description:
      "Empty for fixed pricing; one or more real choices when price is null.",
  })
  priceChoices!: SourcePriceChoiceDto[];
}

export class SourceProductUpdateDto extends SourceProductDto {
  @ApiProperty({
    type: Boolean,
    enum: [true],
    required: false,
    description: "Remove the current image. Omission preserves it.",
  })
  removeImage?: true;
}
