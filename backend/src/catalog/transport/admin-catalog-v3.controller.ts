import {
  Controller,
  Get,
  Param,
  UseGuards,
  type StreamableFile,
} from "@nestjs/common";
import { ApiBearerAuth, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import { GetAdminCatalogUseCase } from "../application/get-admin-catalog.use-case";
import { AdminCatalogV3Dto } from "./admin-catalog-v3.dto";
import { parseCatalogUuid } from "./catalog-command.validation";
import {
  ProductImageRoute,
  productImageResponse,
} from "./product-image.response";

@ApiTags("catalog-v3")
@Controller("api/v3/backoffice/catalog")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Administrator")
@ApiBearerAuth()
export class AdminCatalogV3Controller {
  constructor(private readonly catalog: GetAdminCatalogUseCase) {}

  @ProductImageRoute()
  @ApiResponse({ status: 401, type: ApiHttpErrorDto })
  @ApiResponse({ status: 403, type: ApiHttpErrorDto })
  async getImage(@Param("imageId") imageId: string): Promise<StreamableFile> {
    return productImageResponse(
      await this.catalog.getImage(parseCatalogUuid(imageId, "imageId")),
    );
  }

  @Get()
  @ApiResponse({ status: 200, type: AdminCatalogV3Dto })
  async get(): Promise<AdminCatalogV3Dto> {
    const value = await this.catalog.executeV3();

    return {
      categories: value.categories.map(
        ({ id, name, description, sortOrder, isActive }) => ({
          id,
          name,
          description,
          sortOrder,
          isActive,
        }),
      ),
      products: value.products.map(
        ({
          id,
          categoryId,
          optionRules,
          imageId,
          name,
          description,
          price,
          portionLabel,
          sortOrder,
          isActive,
          isAvailable,
        }) => ({
          id,
          categoryId,
          optionRules,
          imageId,
          name,
          description,
          price,
          portionLabel,
          sortOrder,
          isActive,
          isAvailable,
          priceChoices: value.priceChoices
            .filter((choice) => choice.productId === id)
            .map(
              ({
                id: choiceId,
                portionLabel: choiceLabel,
                price: choicePrice,
                sortOrder: choiceSortOrder,
                isAvailable: choiceAvailable,
              }) => ({
                id: choiceId,
                portionLabel: choiceLabel,
                price: choicePrice,
                sortOrder: choiceSortOrder,
                isAvailable: choiceAvailable,
              }),
            ),
        }),
      ),
      modifierGroups: value.modifierGroups.map(
        ({
          id,
          name,
          displayMode,
          sections,
          selectionType,
          minSelect,
          maxSelect,
          isActive,
        }) => ({
          id,
          name,
          displayMode,
          sections,
          selectionType,
          minSelect,
          maxSelect,
          isActive,
        }),
      ),
      modifierOptions: value.modifierOptions.map(
        ({
          id,
          groupId,
          sectionId,
          inheritsPrice,
          name,
          priceDelta,
          sortOrder,
          isDefault,
          isAvailable,
        }) => ({
          id,
          groupId,
          sectionId,
          inheritsPrice,
          name,
          priceDelta,
          sortOrder,
          isDefault,
          isAvailable,
        }),
      ),
      categoryModifierGroups: value.categoryModifierGroups.map(
        ({ categoryId, groupId, sortOrder }) => ({
          categoryId,
          groupId,
          sortOrder,
        }),
      ),
    };
  }
}
