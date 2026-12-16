import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import { ManageStaffUsersUseCase } from "../application/manage-staff-users.use-case";
import { CustomerDetailsDto, CustomersResponseDto } from "./membership.dto";
import { executeIdentityCommand } from "./membership.projection";
import { parseCustomersQuery, parseUserId } from "./staff-users.validation";

@ApiTags("backoffice-customers")
@Controller("api/v3/backoffice/customers")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Administrator")
@ApiBearerAuth()
@ApiResponse({ status: 400, type: ApiHttpErrorDto })
@ApiResponse({ status: 401, type: ApiHttpErrorDto })
@ApiResponse({ status: 403, type: ApiHttpErrorDto })
@ApiResponse({ status: 500, type: ApiHttpErrorDto })
export class CustomersController {
  constructor(private readonly users: ManageStaffUsersUseCase) {}
  @Get()
  @ApiOperation({
    summary: "Список зарегистрированных клиентов",
    description:
      "Administrator; literal name/phone search, strict single search query. Includes the customer account block status. Ordered by name NULLS LAST, phoneE164, id.",
  })
  @ApiQuery({ name: "search", type: String, required: false })
  @ApiResponse({ status: 200, type: CustomersResponseDto })
  async list(@Query() query: unknown): Promise<CustomersResponseDto> {
    return {
      customers: (
        await this.users.listCustomers(parseCustomersQuery(query).search)
      ).map((customer) => ({
        ...customer,
        registeredAt: customer.registeredAt.toISOString(),
      })),
    };
  }

  @Get(":userId")
  @ApiParam({ name: "userId", format: "uuid" })
  @ApiOperation({
    summary: "Профиль клиента и история ограничения заказов",
    description:
      "Registered customer account by UUID. Includes current block reason when known and moderation events newest first.",
  })
  @ApiResponse({ status: 200, type: CustomerDetailsDto })
  @ApiResponse({
    status: 404,
    type: ApiHttpErrorDto,
    description: "USER_NOT_FOUND",
  })
  get(@Param("userId") userId: string): Promise<CustomerDetailsDto> {
    const id = parseUserId(userId);

    return executeIdentityCommand(
      () => this.users.getCustomer(id),
      (customer) => ({
        ...customer,
        registeredAt: customer.registeredAt.toISOString(),
        history: customer.history.map((event) => ({
          ...event,
          occurredAt: event.occurredAt.toISOString(),
        })),
      }),
    );
  }
}
