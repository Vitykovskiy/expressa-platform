import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiParam,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentAuth } from "../../auth/transport/current-auth.decorator";
import type { CurrentAuth as CurrentAuthData } from "../../auth/transport/current-auth.decorator.types";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import {
  ApiHttpErrorDto,
  ApiValidationErrorDto,
} from "../../platform/observability/http-error.dto";
import { ManageModifiersUseCase } from "../application/manage-modifiers.use-case";
import { ModifierAdminError } from "../domain/modifier-admin.policy";
import type { AdminModifierOption } from "../domain/modifier-admin.policy.types";
import {
  catalogModifiersApiTag,
  catalogModifiersControllerPath,
  modifierErrorResponses,
} from "./catalog-modifiers.controller.constants";
import {
  ModifierOptionResponseDto,
  ReorderModifierOptionsDto,
} from "./catalog-modifiers.controller.dto";
import type { ModifierRequestContext } from "./catalog-modifiers.controller.dto.types";
import { modifierOptionResponse } from "./catalog-modifier.response";
import {
  assertCatalogUuid,
  isCatalogUuid,
  requireCatalogRequestId,
} from "./catalog-command.validation";
import { validationError } from "./catalog-validation-error";

@ApiTags(catalogModifiersApiTag)
@Controller(catalogModifiersControllerPath)
@UseGuards(SessionGuard, RolesGuard)
@Roles("Administrator")
@ApiBearerAuth()
@ApiResponse({ status: HttpStatus.UNAUTHORIZED, type: ApiHttpErrorDto })
@ApiResponse({ status: HttpStatus.FORBIDDEN, type: ApiHttpErrorDto })
@ApiResponse({
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  type: ApiHttpErrorDto,
})
export class CatalogModifiersController {
  constructor(private readonly manageModifiers: ManageModifiersUseCase) {}

  @Delete(":groupId")
  @ApiParam({ name: "groupId", format: "uuid" })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Архивировать группу добавок" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, type: ApiValidationErrorDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, type: ApiHttpErrorDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, type: ApiHttpErrorDto })
  async archiveGroup(
    @Param("groupId") groupId: string,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: ModifierRequestContext,
  ): Promise<void> {
    assertCatalogUuid(groupId, "groupId");
    await executeVoid(() =>
      this.manageModifiers.archiveGroup({
        groupId,
        actorId: auth.userId,
        requestId: requireCatalogRequestId(request.requestId),
      }),
    );
  }
  @Post(":groupId/options/reorder")
  @ApiParam({ name: "groupId", format: "uuid" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Переупорядочить все варианты добавок группы" })
  @ApiResponse({ status: 200, type: ModifierOptionResponseDto, isArray: true })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, type: ApiValidationErrorDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, type: ApiHttpErrorDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, type: ApiHttpErrorDto })
  async reorderOptions(
    @Param("groupId") groupId: string,
    @Body() body: ReorderModifierOptionsDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: ModifierRequestContext,
  ): Promise<ModifierOptionResponseDto[]> {
    assertCatalogUuid(groupId, "groupId");
    if (
      !Array.isArray(body?.optionIds) ||
      body.optionIds.some((id) => !isCatalogUuid(id))
    ) {
      throw validationError([
        { path: "optionIds", reason: "Must be an array of UUIDs" },
      ]);
    }

    return executeOptions(() =>
      this.manageModifiers.reorderOptions({
        groupId,
        optionIds: body.optionIds,
        actorId: auth.userId,
        requestId: requireCatalogRequestId(request.requestId),
      }),
    );
  }
  @Delete("options/:optionId")
  @ApiParam({ name: "optionId", format: "uuid" })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Архивировать вариант добавки" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, type: ApiValidationErrorDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, type: ApiHttpErrorDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, type: ApiHttpErrorDto })
  async archiveOption(
    @Param("optionId") optionId: string,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: ModifierRequestContext,
  ): Promise<void> {
    assertCatalogUuid(optionId, "optionId");
    await executeVoid(() =>
      this.manageModifiers.archiveOption({
        optionId,
        actorId: auth.userId,
        requestId: requireCatalogRequestId(request.requestId),
      }),
    );
  }
}

async function executeOptions(
  command: () => Promise<AdminModifierOption[]>,
): Promise<ModifierOptionResponseDto[]> {
  try {
    return (await command()).map(modifierOptionResponse);
  } catch (error) {
    throwModifierError(error);
  }
}

async function executeVoid(command: () => Promise<void>): Promise<void> {
  try {
    await command();
  } catch (error) {
    throwModifierError(error);
  }
}

function throwModifierError(error: unknown): never {
  if (!(error instanceof ModifierAdminError)) {
    throw error;
  }

  if (error.code === "MODIFIER_INVALID") {
    throw validationError(error.fields);
  }

  let response: (typeof modifierErrorResponses)[keyof typeof modifierErrorResponses] =
    modifierErrorResponses.reorderInvalid;

  if (error.code === "MODIFIER_GROUP_NOT_FOUND") {
    response = modifierErrorResponses.groupNotFound;
  } else if (error.code === "MODIFIER_GROUP_ARCHIVED") {
    response = modifierErrorResponses.groupArchived;
  } else if (error.code === "MODIFIER_OPTION_NOT_FOUND") {
    response = modifierErrorResponses.optionNotFound;
  } else if (error.code === "MODIFIER_OPTION_ARCHIVED") {
    response = modifierErrorResponses.optionArchived;
  }

  const status = error.code.endsWith("_NOT_FOUND")
    ? HttpStatus.NOT_FOUND
    : HttpStatus.CONFLICT;

  throw new HttpException(response, status);
}
