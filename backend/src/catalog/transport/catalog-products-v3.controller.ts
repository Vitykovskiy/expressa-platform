import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from "@nestjs/swagger";
import { CurrentAuth } from "../../auth/transport/current-auth.decorator";
import type { CurrentAuth as Auth } from "../../auth/transport/current-auth.decorator.types";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import {
  ApiHttpErrorDto,
  ApiValidationErrorDto,
} from "../../platform/observability/http-error.dto";
import { ManageV3ProductsUseCase } from "../application/manage-products.use-case";
import { isNonNegativeInt32 } from "../domain/catalog-integer";
import { ProductAdminError } from "../domain/product-admin.policy";
import type { V3ProductDetails } from "../domain/product-admin.policy.types";
import {
  V3ProductDto,
  V3ProductResponseDto,
  V3ReorderProductsDto,
} from "./catalog-products-v3.dto";
import { catalogV3ProductResponse } from "./catalog-products-v3.response";
import type { CatalogV3ProductResponse } from "./catalog-products-v3.response.types";
import {
  assertCatalogUuid,
  parseCatalogUuidArray,
} from "./catalog-command.validation";
import { validationError } from "./catalog-validation-error";

@ApiTags("catalog-v3")
@Controller("api/v3/backoffice/catalog/products")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Administrator")
@ApiBearerAuth()
export class CatalogProductsV3Controller {
  constructor(private readonly products: ManageV3ProductsUseCase) {}

  @Post()
  @ApiOperation({ summary: "Create a v3 catalog product" })
  @ApiResponse({ status: 201, type: V3ProductResponseDto })
  async create(
    @Body() body: V3ProductDto,
    @CurrentAuth() auth: Auth,
    @Req() request: { requestId?: string },
  ): Promise<CatalogV3ProductResponse> {
    const details = parseProductDetails(body);

    const product = await execute(() =>
      this.products.create({
        ...details,
        actorId: auth.userId,
        requestId: request.requestId ?? "unknown-request",
      }),
    );

    return catalogV3ProductResponse(product);
  }

  @Patch(":productId")
  @ApiOperation({ summary: "Update a v3 catalog product" })
  @ApiParam({ name: "productId", format: "uuid" })
  @ApiResponse({ status: 200, type: V3ProductResponseDto })
  @ApiExtraModels(ApiValidationErrorDto, ApiHttpErrorDto)
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      "Invalid product request or malformed JSON. Omit a price choice ID to create a choice. Each supplied ID must identify a distinct, unarchived choice of this product.",
    schema: {
      oneOf: [
        {
          allOf: [
            { $ref: getSchemaPath(ApiValidationErrorDto) },
            {
              properties: {
                code: { type: "string", enum: ["VALIDATION_ERROR"] },
              },
            },
          ],
        },
        {
          allOf: [
            { $ref: getSchemaPath(ApiHttpErrorDto) },
            { properties: { code: { type: "string", enum: ["BAD_REQUEST"] } } },
          ],
        },
      ],
    },
  })
  async update(
    @Param("productId") productId: string,
    @Body() body: V3ProductDto,
    @CurrentAuth() auth: Auth,
    @Req() request: { requestId?: string },
  ): Promise<CatalogV3ProductResponse> {
    assertCatalogUuid(productId, "productId");
    const details = parseProductDetails(body);

    const product = await execute(() =>
      this.products.update({
        ...details,
        productId,
        actorId: auth.userId,
        requestId: request.requestId ?? "unknown-request",
      }),
    );

    return catalogV3ProductResponse(product);
  }

  @Post("reorder")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reorder all current v3 products in a category" })
  @ApiResponse({ status: 200, type: V3ProductResponseDto, isArray: true })
  async reorder(
    @Body() body: V3ReorderProductsDto,
    @CurrentAuth() auth: Auth,
    @Req() request: { requestId?: string },
  ): Promise<CatalogV3ProductResponse[]> {
    assertCatalogUuid(body?.categoryId, "categoryId");
    const productIds = parseCatalogUuidArray(body.productIds, "productIds");

    const products = await execute(() =>
      this.products.reorder({
        categoryId: body.categoryId,
        productIds,
        actorId: auth.userId,
        requestId: request.requestId ?? "unknown-request",
      }),
    );

    return products.map(catalogV3ProductResponse);
  }

  @Delete(":productId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Archive a v3 catalog product" })
  @ApiParam({ name: "productId", format: "uuid" })
  @ApiResponse({ status: 204 })
  async archive(
    @Param("productId") productId: string,
    @CurrentAuth() auth: Auth,
    @Req() request: { requestId?: string },
  ): Promise<void> {
    assertCatalogUuid(productId, "productId");

    return execute(() =>
      this.products.archive({
        productId,
        actorId: auth.userId,
        requestId: request.requestId ?? "unknown-request",
      }),
    );
  }
}

function parseProductDetails(body: V3ProductDto): V3ProductDetails {
  assertCatalogUuid(body?.categoryId, "categoryId");

  if (typeof body.name !== "string" || body.name.trim() === "") {
    throw validationError([
      { path: "name", reason: "Must be a non-empty string" },
    ]);
  }

  if (typeof body.description !== "string") {
    throw validationError([
      { path: "description", reason: "Must be a string" },
    ]);
  }

  if (
    typeof body.isActive !== "boolean" ||
    typeof body.isAvailable !== "boolean"
  ) {
    throw validationError([{ path: "body", reason: "Invalid product" }]);
  }

  if (!isNonNegativeInt32(body.sortOrder)) {
    throw validationError([
      { path: "sortOrder", reason: "Must be a non-negative int32" },
    ]);
  }

  if (!(body.price === null || isNonNegativeInt32(body.price))) {
    throw validationError([
      { path: "price", reason: "Must be a non-negative int32 or null" },
    ]);
  }

  if (!(body.portionLabel === null || typeof body.portionLabel === "string")) {
    throw validationError([
      { path: "portionLabel", reason: "Must be a string or null" },
    ]);
  }

  if (!Array.isArray(body.priceChoices)) {
    throw validationError([
      { path: "priceChoices", reason: "Must be an array" },
    ]);
  }

  const priceChoices = body.priceChoices.map((choice, index) => {
    if (
      typeof choice?.portionLabel !== "string" ||
      choice.portionLabel.trim() === ""
    ) {
      throw validationError([
        {
          path: `priceChoices.${index}.portionLabel`,
          reason: "Must be a non-empty string",
        },
      ]);
    }

    if (
      !isNonNegativeInt32(choice.price) ||
      !isNonNegativeInt32(choice.sortOrder) ||
      typeof choice.isAvailable !== "boolean"
    ) {
      throw validationError([
        { path: `priceChoices.${index}`, reason: "Invalid price choice" },
      ]);
    }

    const fields = {
      portionLabel: choice.portionLabel,
      price: choice.price,
      sortOrder: choice.sortOrder,
      isAvailable: choice.isAvailable,
    };

    if (choice.id === undefined) {
      return fields;
    }

    assertCatalogUuid(choice.id, `priceChoices.${index}.id`);

    return { id: choice.id, ...fields };
  });

  return {
    categoryId: body.categoryId,
    name: body.name,
    description: body.description,
    price: body.price,
    portionLabel: body.portionLabel,
    priceChoices,
    sortOrder: body.sortOrder,
    isActive: body.isActive,
    isAvailable: body.isAvailable,
  };
}

async function execute<Result>(action: () => Promise<Result>): Promise<Result> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ProductAdminError) {
      if (error.code === "PRODUCT_INVALID") {
        throw validationError(error.fields);
      }

      throw new HttpException(
        { code: error.code, message: "Invalid catalog command" },
        error.code === "PRODUCT_NOT_FOUND" ||
          error.code === "PRODUCT_CATEGORY_NOT_FOUND"
          ? 404
          : 409,
      );
    }

    throw error;
  }
}
