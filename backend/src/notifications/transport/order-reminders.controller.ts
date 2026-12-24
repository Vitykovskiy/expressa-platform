import { Controller, Get, Header, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import { OrderRemindersUseCase } from "../application/order-reminders.use-case";
import { OrderAttentionDto } from "./order-reminders.dto";

@ApiTags("backoffice-orders-v3")
@Controller("api/v3/backoffice/order-reminders")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Staff")
@ApiBearerAuth()
export class OrderRemindersController {
  constructor(private readonly reminders: OrderRemindersUseCase) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({
    summary:
      "Active orders requiring staff attention, independent of push delivery",
  })
  @ApiResponse({ status: 200, type: OrderAttentionDto, isArray: true })
  @ApiResponse({ status: 401, type: ApiHttpErrorDto })
  @ApiResponse({ status: 403, type: ApiHttpErrorDto })
  @ApiResponse({ status: 500, type: ApiHttpErrorDto })
  list(): Promise<OrderAttentionDto[]> {
    return this.reminders.attention();
  }
}
