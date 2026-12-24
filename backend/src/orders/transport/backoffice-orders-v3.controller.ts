import { SourceOrderActionsUseCase } from "../application/source-order-actions.use-case";
import type { SourceOrderCommand } from "../application/source-order-actions.types";
import { toOrderMetadataDto } from "./order-metadata.mapper";
import type { SourceOrderRequest } from "./order-metadata.dto.types";
import type { OrderDetails } from "../domain/order-lifecycle.types";
import { CurrentAuth } from "../../auth/transport/current-auth.decorator";
import type { CurrentAuth as CurrentAuthData } from "../../auth/transport/current-auth.decorator.types";
import { clockPort } from "../../auth/application/clock.constants";
import type { Clock } from "../../auth/application/clock.types";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import {
  Controller,
  Body,
  Post,
  HttpCode,
  Inject,
  Req,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiParam,
  ApiOperation,
} from "@nestjs/swagger";
import { Roles } from "../../auth/transport/roles.decorator";
import { RolesGuard } from "../../auth/transport/roles.guard";
import { SessionGuard } from "../../auth/transport/session.guard";
import { GetOrdersUseCase } from "../application/get-orders.use-case";
import { orderStages } from "../domain/order-lifecycle.constants";
import { OrderNotFoundError } from "../domain/order-lifecycle.errors";
import {
  BackofficeOrderV3ResponseDto,
  BackofficeOrdersV3QueryDto,
  SourceOrderReadyDto,
  SourceOrderRejectDto,
} from "./backoffice-orders-v3.dto";
import type { BackofficeOrderV3Dto } from "./backoffice-orders-v3.dto.types";
import { BackofficeCustomerOrdersPageDto } from "./backoffice-customer-orders.dto";
import {
  throwOrderCommandHttpError,
  toBackofficeOrderEventDto,
  toOrderV3ItemDto,
} from "./order-response.mapper";
import {
  assertBackofficeOrderId,
  encodeCustomerOrdersCursor,
  isOrderRequestObject,
  isOrderUuid,
  readCustomerOrdersCursor,
  throwBackofficeOrderValidationError,
} from "./order-request.validation";

@ApiTags("backoffice-orders-v3")
@Controller("api/v3/backoffice/orders")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Staff")
@ApiBearerAuth()
@ApiResponse({ status: 400, type: ApiHttpErrorDto })
@ApiResponse({ status: 401, type: ApiHttpErrorDto })
@ApiResponse({ status: 403, type: ApiHttpErrorDto })
@ApiResponse({ status: 404, type: ApiHttpErrorDto })
@ApiResponse({ status: 409, type: ApiHttpErrorDto })
@ApiResponse({ status: 500, type: ApiHttpErrorDto })
export class BackofficeOrdersV3Controller {
  constructor(
    private readonly getOrders: GetOrdersUseCase,
    private readonly sourceActions: SourceOrderActionsUseCase,
    @Inject(clockPort) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiOperation({
    summary: "List staff orders, newest first",
    description: "Ordered by createdAt descending, then id ascending.",
  })
  @ApiQuery({
    name: "stage",
    required: false,
    enum: ["CREATED", "ACCEPTED", "PREPARING", "READY", "ISSUED"],
  })
  @ApiQuery({
    name: "date",
    required: false,
    type: String,
    description: "Дата создания заказа в Москве (YYYY-MM-DD)",
  })
  @ApiQuery({ name: "number", required: false })
  @ApiQuery({
    name: "view",
    required: false,
    enum: ["all", "new", "confirmed", "ready"],
  })
  @ApiResponse({
    status: 200,
    type: BackofficeOrderV3ResponseDto,
    isArray: true,
  })
  async list(
    @Query() query: BackofficeOrdersV3QueryDto,
  ): Promise<BackofficeOrderV3Dto[]> {
    assertQuery(query);
    const orders = await this.getOrders.list({
      date: query.date,
      stage: query.stage,
      number: query.number,
      view: query.view,
    });

    return orders.map(toStaffDto);
  }

  @Get("by-customer/:customerId")
  @Roles("Administrator")
  @ApiParam({ name: "customerId", format: "uuid" })
  @ApiQuery({
    name: "cursor",
    required: false,
    type: String,
    description: "Opaque nextCursor from the preceding order history page.",
  })
  @ApiOperation({
    summary: "История заказов клиента",
    description:
      "Administrator only. Up to 20 orders for the path account UUID, newest first. Items use the stored purchase snapshot.",
  })
  @ApiResponse({ status: 200, type: BackofficeCustomerOrdersPageDto })
  async listByCustomer(
    @Param("customerId") customerId: string,
    @Query() query: unknown,
  ): Promise<BackofficeCustomerOrdersPageDto> {
    if (
      !isOrderUuid(customerId) ||
      !isOrderRequestObject(query) ||
      Object.keys(query).some((key) => key !== "cursor")
    ) {
      throwBackofficeOrderValidationError();
    }

    const page = await this.getOrders.listForCustomer(
      customerId,
      readCustomerOrdersCursor(query.cursor),
    );

    return {
      orders: page.orders.map((order) => ({
        id: order.id,
        number: order.number,
        createdAt: order.createdAt.toISOString(),
        stage: order.stage,
        total: order.total,
        rejected: order.rejection !== null,
        items: order.snapshot.map(({ productName, quantity, lineTotal }) => ({
          productName,
          quantity,
          lineTotal,
        })),
      })),
      nextCursor: encodeCustomerOrdersCursor(page.nextCursor),
    };
  }

  @Get(":orderId")
  @ApiResponse({ status: 200, type: BackofficeOrderV3ResponseDto })
  async details(
    @Param("orderId") orderId: string,
  ): Promise<BackofficeOrderV3Dto> {
    assertBackofficeOrderId(orderId);
    try {
      const order = await this.getOrders.details(orderId);

      return toStaffDto(order);
    } catch (error) {
      if (error instanceof OrderNotFoundError) {
        throw new HttpException(
          { code: error.code, message: error.message, details: null },
          HttpStatus.NOT_FOUND,
        );
      }

      throw error;
    }
  }
  @Post(":orderId/ready")
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: "orderId", format: "uuid" })
  @ApiResponse({ status: 200, type: BackofficeOrderV3ResponseDto })
  ready(
    @Param("orderId") orderId: string,
    @Body() body: SourceOrderReadyDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: SourceOrderRequest,
  ): Promise<BackofficeOrderV3Dto> {
    if (!isOrderRequestObject(body) || Object.keys(body).length !== 0) {
      throwBackofficeOrderValidationError();
    }

    return this.applyAction({
      action: "ready",
      orderId,
      actorId: auth.userId,
      occurredAt: this.clock.now(),
      requestId: getRequestId(request),
    });
  }

  @Post(":orderId/reject")
  @ApiOperation({
    summary: "Cancel an order before handover",
    description:
      "Cancels an order in CREATED, ACCEPTED, PREPARING or READY. The response retains the current stage and history and includes terminal rejection metadata. An issued or already canceled order returns 409 ORDER_STAGE_CONFLICT.",
  })
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: "orderId", format: "uuid" })
  @ApiResponse({ status: 200, type: BackofficeOrderV3ResponseDto })
  reject(
    @Param("orderId") orderId: string,
    @Body() body: SourceOrderRejectDto,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: SourceOrderRequest,
  ): Promise<BackofficeOrderV3Dto> {
    if (
      !isOrderRequestObject(body) ||
      typeof body.reason !== "string" ||
      body.reason.trim() === "" ||
      Object.keys(body).some((key) => key !== "reason")
    ) {
      throwBackofficeOrderValidationError();
    }

    return this.applyAction({
      action: "reject",
      reason: body.reason,
      orderId,
      actorId: auth.userId,
      occurredAt: this.clock.now(),
      requestId: getRequestId(request),
    });
  }

  private async applyAction(
    command: SourceOrderCommand,
  ): Promise<BackofficeOrderV3Dto> {
    assertBackofficeOrderId(command.orderId);
    try {
      return toStaffDto(await this.sourceActions.execute(command));
    } catch (error) {
      throwOrderCommandHttpError(error);
    }
  }
}

function assertQuery(query: BackofficeOrdersV3QueryDto): void {
  if (
    !isOrderRequestObject(query) ||
    Object.keys(query).some(
      (key) => !["stage", "number", "view", "date"].includes(key),
    )
  ) {
    throwBackofficeOrderValidationError();
  }

  if (query.date !== undefined) {
    const date = query.date;

    if (
      typeof date !== "string" ||
      !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    ) {
      throwBackofficeOrderValidationError();
    }
  }

  if (
    query.stage !== undefined &&
    !orderStages.some((stage) => stage === query.stage)
  ) {
    throwBackofficeOrderValidationError();
  }

  if (
    query.number !== undefined &&
    (typeof query.number !== "string" ||
      query.number.trim() === "" ||
      query.number.length > 64)
  ) {
    throwBackofficeOrderValidationError();
  }

  if (
    query.view !== undefined &&
    (typeof query.view !== "string" ||
      !["all", "new", "confirmed", "ready"].includes(query.view))
  ) {
    throwBackofficeOrderValidationError();
  }

  if (query.stage !== undefined && query.view !== undefined) {
    throwBackofficeOrderValidationError();
  }
}

function getRequestId(request: SourceOrderRequest): string {
  if (
    typeof request.requestId !== "string" ||
    request.requestId.trim() === ""
  ) {
    throw new Error("Missing request identity");
  }

  return request.requestId;
}

function toStaffDto(order: OrderDetails): BackofficeOrderV3Dto {
  return {
    id: order.id,
    number: order.number,
    createdAt: order.createdAt.toISOString(),
    total: order.total,
    stage: order.stage,
    pickupMode: order.pickupMode,
    customer: { ...order.customer, name: order.customer.name ?? null },
    ...toOrderMetadataDto(order),
    snapshot: order.snapshot.map(toOrderV3ItemDto),
    events: order.events.map(toBackofficeOrderEventDto),
  };
}
