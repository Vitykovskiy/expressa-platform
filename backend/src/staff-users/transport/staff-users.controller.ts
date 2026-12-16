import { toAccountDto, executeIdentityCommand } from "./membership.projection";
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentAuth } from "../../auth/transport/current-auth.decorator";
import type { CurrentAuth as CurrentAuthData } from "../../auth/transport/current-auth.decorator.types";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import { userRoles } from "../../auth/domain/auth.constants";
import {
  ApiHttpErrorDto,
  ApiValidationErrorDto,
} from "../../platform/observability/http-error.dto";
import { ManageStaffUsersUseCase } from "../application/manage-staff-users.use-case";
import {
  ChangeStaffUserBlockDto,
  CreateStaffUserDto,
  StaffUserDto,
  StaffUsersResponseDto,
} from "./staff-users.dto";
import type { StaffUsersRequestContext } from "./staff-users.controller.types";
import {
  invalidUserField,
  parseCreateUser,
  parseUserBody,
  parseUserId,
  parseUsersQuery,
  readUserCommandContext,
} from "./staff-users.validation";

@ApiTags("backoffice-users")
@Controller("api/v3/backoffice/users")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Administrator")
@ApiBearerAuth()
@ApiResponse({ status: 400, type: ApiValidationErrorDto })
@ApiResponse({ status: 401, type: ApiHttpErrorDto })
@ApiResponse({ status: 403, type: ApiHttpErrorDto })
@ApiResponse({ status: 500, type: ApiHttpErrorDto })
export class StaffUsersController {
  constructor(private readonly users: ManageStaffUsersUseCase) {}

  @Get()
  @ApiOperation({
    summary: "Список аккаунтов",
    description:
      "Customer and staff accounts have separate IDs even when they share a phone. blocked applies to this account.",
  })
  @ApiQuery({
    name: "search",
    type: String,
    required: false,
    description: "Literal name or phone substring",
  })
  @ApiQuery({ name: "role", enum: userRoles, required: false })
  @ApiQuery({ name: "blocked", type: Boolean, required: false })
  @ApiResponse({ status: 200, type: StaffUsersResponseDto })
  async list(@Query() query: unknown): Promise<StaffUsersResponseDto> {
    const users = await this.users.list(parseUsersQuery(query));

    return { users: users.map(toAccountDto) };
  }

  @Post()
  @ApiOperation({
    summary: "Создать пользователя",
    description:
      "The role selects the account context. Phone uniqueness applies within that context.",
  })
  @ApiResponse({ status: 201, type: StaffUserDto })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description: "USER_PHONE_CONFLICT",
  })
  async create(
    @Body() body: CreateStaffUserDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: StaffUsersRequestContext,
  ): Promise<StaffUserDto> {
    const details = parseCreateUser(body);

    return executeIdentityCommand(
      () => this.users.create({ ...details, ...commandContext(auth, request) }),
      toAccountDto,
    );
  }

  @Patch(":userId/block")
  @ApiParam({ name: "userId", format: "uuid" })
  @ApiOperation({
    summary: "Глобальная блокировка аккаунта",
    description:
      "Staff block revokes sessions and removes push associations for this account ID. Customer block restricts new orders, requires a nonblank reason, and preserves sign-in and existing orders. Employee work access uses /employees/{userId}/access.",
  })
  @ApiResponse({ status: 200, type: StaffUserDto })
  @ApiResponse({
    status: 404,
    type: ApiHttpErrorDto,
    description: "USER_NOT_FOUND",
  })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description: "USER_ACCESS_CONFLICT",
  })
  async changeBlocked(
    @Param("userId") userId: string,
    @Body() body: ChangeStaffUserBlockDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: StaffUsersRequestContext,
  ): Promise<StaffUserDto> {
    const { blocked, reason } = parseUserBody(body, ["blocked", "reason"]);

    if (typeof blocked !== "boolean") {
      throw invalidUserField("blocked");
    }

    if (reason !== undefined && typeof reason !== "string") {
      throw invalidUserField("reason");
    }

    return executeIdentityCommand(
      () =>
        this.users.changeBlocked({
          userId: parseUserId(userId),
          blocked,
          reason,
          ...commandContext(auth, request),
        }),
      toAccountDto,
    );
  }
}

function commandContext(
  auth: CurrentAuthData,
  request: StaffUsersRequestContext,
) {
  return readUserCommandContext(auth, request, "Missing request identifier");
}
