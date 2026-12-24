import { toCurrentUserDto } from "./current-user.projection";
import {
  Controller,
  Get,
  Body,
  Patch,
  Post,
  HttpCode,
  HttpStatus,
  ForbiddenException,
  HttpException,
  Req,
  Res,
  Headers,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { CompleteCustomerRegistrationUseCase } from "../application/complete-customer-registration.use-case";
import { AccessDeniedError } from "../domain/auth.errors";
import {
  CustomerRegistrationForbiddenError,
  CustomerRegistrationNameConflictError,
  CustomerRegistrationUnavailableError,
} from "../domain/customer-registration.errors";
import { CompleteCustomerRegistrationDto } from "./customer-registration.dto";
import { parseRegistrationName } from "./customer-registration.validation";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import {
  authErrorResponses,
  customerNameBody,
} from "./auth.controller.constants";
import type { AuthErrorResponse, AuthRequest } from "./auth.controller.types";
import type { Response } from "express";
import { CurrentAuth } from "./current-auth.decorator";
import type { CurrentAuth as CurrentAuthData } from "./current-auth.decorator.types";
import { CurrentUserDto } from "./auth.dto";
import { readBearerToken } from "./request-headers";
import { SessionGuard } from "./session.guard";

@ApiTags("auth")
@Controller("me")
export class MeController {
  constructor(
    private readonly registration: CompleteCustomerRegistrationUseCase,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Получить текущего пользователя" })
  @ApiResponse({ status: 200, type: CurrentUserDto })
  async currentUser(
    @Headers("authorization") authorization: string | undefined,
    @CurrentAuth() auth: CurrentAuthData,
  ): Promise<CurrentUserDto> {
    const accessToken = readBearerToken(authorization);

    if (accessToken === null) {
      throw new UnauthorizedException();
    }

    try {
      return toCurrentUserDto(
        await this.registration.currentUser(accessToken, auth.sessionId),
      );
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        throw new UnauthorizedException();
      }

      throw error;
    }
  }

  @Patch()
  @UseGuards(SessionGuard, RolesGuard)
  @Roles("Customer")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Изменить своё имя в зарегистрированном аккаунте покупателя",
  })
  @ApiBody(customerNameBody)
  @ApiResponse({ status: 200, type: CurrentUserDto })
  @ApiResponse({ status: 400, type: ApiHttpErrorDto })
  @ApiResponse({ status: 401, type: ApiHttpErrorDto })
  @ApiResponse({ status: 403, type: ApiHttpErrorDto })
  @ApiResponse({ status: 503, type: ApiHttpErrorDto })
  updateName(
    @Body() body: CompleteCustomerRegistrationDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Res({ passthrough: true }) response: Response,
    @Req() request: AuthRequest,
  ): Promise<CurrentUserDto | AuthErrorResponse> {
    return this.saveName("updateName", body, auth, response, request);
  }

  @Post("registration")
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, RolesGuard)
  @Roles("CustomerContext")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Завершить первую регистрацию клиента",
    description:
      "Registers the signed-in customer account using the supplied name. A staff account with the same phone is independent. Repeats return the registered profile.",
  })
  @ApiBody(customerNameBody)
  @ApiResponse({ status: 200, type: CurrentUserDto })
  @ApiResponse({ status: 400, type: ApiHttpErrorDto })
  @ApiResponse({ status: 401, type: ApiHttpErrorDto })
  @ApiResponse({ status: 403, type: ApiHttpErrorDto })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description: "USER_NAME_CONFLICT",
  })
  @ApiResponse({ status: 503, type: ApiHttpErrorDto })
  completeRegistration(
    @Body() body: CompleteCustomerRegistrationDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Res({ passthrough: true }) response: Response,
    @Req() request: AuthRequest,
  ): Promise<CurrentUserDto | AuthErrorResponse> {
    return this.saveName("complete", body, auth, response, request);
  }

  private async saveName(
    operation: "complete" | "updateName",
    body: CompleteCustomerRegistrationDto,
    auth: CurrentAuthData,
    response: Response,
    request: AuthRequest,
  ): Promise<CurrentUserDto | AuthErrorResponse> {
    const name = parseRegistrationName(body);

    try {
      return toCurrentUserDto(
        await this.registration[operation]({
          userId: auth.userId,
          sessionId: auth.sessionId,
          name,
        }),
      );
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        throw new UnauthorizedException();
      }

      if (error instanceof CustomerRegistrationForbiddenError) {
        throw new ForbiddenException();
      }

      if (error instanceof CustomerRegistrationNameConflictError) {
        throw new HttpException(
          {
            code: "USER_NAME_CONFLICT",
            message: "Account name differs from the submitted name.",
            details: null,
          },
          HttpStatus.CONFLICT,
        );
      }

      if (error instanceof CustomerRegistrationUnavailableError) {
        response.status(HttpStatus.SERVICE_UNAVAILABLE);

        return {
          ...authErrorResponses.serviceUnavailable,
          requestId: request.requestId ?? "unknown",
        };
      }

      throw error;
    }
  }
}
