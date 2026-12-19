import { ApiProperty } from "@nestjs/swagger";
import type { CatalogModifierSelectionType } from "../domain/catalog.types";

export class ReorderModifierOptionsDto {
  @ApiProperty({ type: "string", format: "uuid", isArray: true })
  optionIds!: string[];
}
export class ModifierGroupResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ["buttons", "picker"] }) displayMode!:
    "buttons" | "picker";
  @ApiProperty({ enum: ["single", "multiple"] })
  selectionType!: CatalogModifierSelectionType;
  @ApiProperty({ format: "int32", type: "integer" }) minSelect!: number;
  @ApiProperty({ format: "int32", type: "integer" }) maxSelect!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: () => ModifierOptionResponseDto, isArray: true })
  options!: ModifierOptionResponseDto[];
}
export class ModifierOptionResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ format: "uuid" }) groupId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ format: "int32", type: "integer", minimum: 0 })
  priceDelta!: number;
  @ApiProperty({ format: "int32", type: "integer", minimum: 0 })
  sortOrder!: number;
  @ApiProperty() isDefault!: boolean;
  @ApiProperty() isAvailable!: boolean;
}
