import {
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Param,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiParam, ApiResponse, ApiTags } from "@nestjs/swagger";
import { CurrentAuth } from "../../auth/transport/current-auth.decorator";
import type { CurrentAuth as Auth } from "../../auth/transport/current-auth.decorator.types";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import {
  ApiHttpErrorDto,
  ApiValidationErrorDto,
} from "../../platform/observability/http-error.dto";
import {
  AvailabilityNotFoundError,
  ManageAvailabilityUseCase,
} from "../application/manage-availability.use-case";
import { priceChoiceIdPattern } from "./backoffice-availability-v3.constants";
import {
  V3AvailabilityDto,
  V3AvailabilityUpdateResponseDto,
} from "./backoffice-availability-v3.dto";
import { validationError } from "./catalog-validation-error";

@ApiTags("availability-v3")
@Controller("api/v3/backoffice/availability")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Staff")
@ApiBearerAuth()
export class BackofficeAvailabilityV3Controller {
  constructor(private readonly availability: ManageAvailabilityUseCase) {}

  @Patch("price-choice/:id")
  @ApiParam({
    name: "id",
    schema: { type: "string", pattern: priceChoiceIdPattern.source },
  })
  @ApiResponse({ status: HttpStatus.OK, type: V3AvailabilityUpdateResponseDto })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, type: ApiValidationErrorDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, type: ApiHttpErrorDto })
  async update(
    @Param("id") id: string,
    @Body() body: V3AvailabilityDto,
    @CurrentAuth() auth: Auth,
    @Req() request: { requestId: string },
  ): Promise<V3AvailabilityUpdateResponseDto> {
    if (!priceChoiceIdPattern.test(id)) {
      throw validationError([{ path: "id", reason: "Must be a UUID" }]);
    }

    const isAvailable = body?.isAvailable;

    if (typeof isAvailable !== "boolean") {
      throw validationError([
        { path: "isAvailable", reason: "Must be a boolean" },
      ]);
    }

    try {
      const updated = await this.availability.execute({
        type: "price_choice",
        id,
        isAvailable,
        actorId: auth.userId,
        requestId: request.requestId,
      });

      return {
        type: "price_choice",
        id: updated.id,
        isAvailable: updated.isAvailable,
      };
    } catch (error) {
      if (!(error instanceof AvailabilityNotFoundError)) {
        throw error;
      }

      throw new HttpException(
        {
          code: "AVAILABILITY_ITEM_NOT_FOUND",
          message: "Availability item not found",
          details: null,
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }
}
