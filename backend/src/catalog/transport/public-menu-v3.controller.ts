import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  type StreamableFile,
} from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { GetPublicMenuUseCase } from "../application/get-public-menu.use-case";
import { PublicMenuV3Dto } from "./public-menu-v3.dto";
import { parseCatalogUuid } from "./catalog-command.validation";
import {
  ProductImageRoute,
  productImageResponse,
} from "./product-image.response";

@ApiTags("menu-v3")
@Controller("api/v3/public/menu")
export class PublicMenuV3Controller {
  constructor(private readonly getPublicMenu: GetPublicMenuUseCase) {}

  @ProductImageRoute()
  async getImage(@Param("imageId") imageId: string): Promise<StreamableFile> {
    return productImageResponse(
      await this.getPublicMenu.getImage(parseCatalogUuid(imageId, "imageId")),
    );
  }

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({
    summary: "Получить публичное меню с ценами и подписями порций",
  })
  @ApiResponse({ status: 200, type: PublicMenuV3Dto })
  @ApiQuery({
    name: "optionLists",
    required: false,
    type: Boolean,
    description: "Include optional pickers without automatic selection.",
  })
  @ApiQuery({
    name: "optionTree",
    type: Boolean,
    required: false,
    description: "Enable nested options with explicit defaults.",
  })
  async getMenu(
    @Query("optionLists") optionLists?: string,
    @Query("optionTree") optionTree?: string,
  ): Promise<PublicMenuV3Dto> {
    return this.getPublicMenu.executeV3(
      optionLists === "true",
      optionTree === "true",
    );
  }
}
