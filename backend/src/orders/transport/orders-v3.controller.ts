import {
  throwOrderCommandHttpError,
  toOrderV3ItemDto,
} from "./order-response.mapper";
import { GetPickupSlotsUseCase } from "../application/get-pickup-slots.use-case";
import { GetActiveOrdersUseCase } from "../application/get-active-orders.use-case";
import { CustomerPickupSlotsDto } from "./pickup-slots.dto";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import type { RequestWithId } from "../../platform/observability/request-observability.middleware.types";
import { clockPort } from "../../auth/application/clock.constants";
import type { Clock } from "../../auth/application/clock.types";
import { CancelCustomerOrderUseCase } from "../application/cancel-customer-order.use-case";
import { toOrderMetadataDto } from "./order-metadata.mapper";
import type { CustomerOrder } from "../application/order-lifecycle.types";
import {
  Body,
  Controller,
  Get,
  Headers,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiHeader,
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
import { CreateOrderUseCase } from "../application/create-order.use-case";
import { GetOrdersUseCase } from "../application/get-orders.use-case";
import type { StoredOrder } from "../application/order-unit-of-work.types";
import {
  minimumOrderItemQuantity,
  maximumOrderCommentLength,
} from "../domain/order.constants";
import {
  CustomerOrderBlockedError,
  IdempotencyKeyReusedError,
  OrderCapacityUnavailableError,
  PickupSlotUnavailableError,
  MenuItemUnavailableError,
  OrderDomainError,
  OrderIntakeClosedError,
  OrderTotalChangedError,
  OrderValidationError,
} from "../domain/order.errors";
import { OrderNotFoundError } from "../domain/order-lifecycle.errors";
import { CreateOrderV3Dto } from "./create-order-v3.dto";
import type { CreateOrderV3Body } from "./create-order-v3.dto.types";
import {
  CustomerOrderV3ResponseDto,
  CustomerActiveOrderCountResponseDto,
  CustomerOrdersV3PageResponseDto,
  OrderV3ResponseDto,
} from "./order-v3.dto";
import type {
  CustomerActiveOrderCountDto,
  CustomerOrderV3Dto,
  CustomerOrdersV3PageDto,
  OrderV3Dto,
} from "./order-v3.dto.types";
import {
  encodeCustomerOrdersCursor,
  isCanonicalTimestamp,
  isOrderRequestObject,
  isOrderUuid,
  readCustomerOrdersCursor,
} from "./order-request.validation";

@ApiTags("orders-v3")
@Controller("api/v3/orders")
@UseGuards(SessionGuard, RolesGuard)
@Roles("Customer")
@ApiBearerAuth()
export class OrdersV3Controller {
  constructor(
    private readonly createOrder: CreateOrderUseCase,
    private readonly getOrders: GetOrdersUseCase,
    private readonly activeOrders: GetActiveOrdersUseCase,
    private readonly getPickupSlots: GetPickupSlotsUseCase,
    private readonly cancelCustomerOrder: CancelCustomerOrderUseCase,
    @Inject(clockPort) private readonly clock: Clock,
  ) {}

  @Get()
  @ApiQuery({
    name: "cursor",
    required: false,
    type: String,
    description: "Opaque nextCursor from the preceding customer orders page.",
  })
  @ApiResponse({ status: 200, type: CustomerOrdersV3PageResponseDto })
  @ApiResponse({ status: 400, type: ApiHttpErrorDto })
  async list(
    @CurrentAuth() auth: CurrentAuthData,
    @Query("cursor") cursor?: unknown,
  ): Promise<CustomerOrdersV3PageDto> {
    const page = await this.getOrders.listForCustomer(
      auth.userId,
      readCustomerOrdersCursor(cursor),
    );

    return {
      orders: page.orders.map(toCustomerDto),
      nextCursor: encodeCustomerOrdersCursor(page.nextCursor),
    };
  }

  @Post(":orderId/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Cancel the customer's own order before acceptance",
    description:
      "Cancels an owned CREATED order. The response preserves its stage and includes terminal rejection metadata.",
  })
  @ApiParam({ name: "orderId", format: "uuid" })
  @ApiResponse({ status: 200, type: CustomerOrderV3ResponseDto })
  @ApiResponse({
    status: 400,
    type: ApiHttpErrorDto,
    description: "VALIDATION_ERROR",
  })
  @ApiResponse({ status: 401, type: ApiHttpErrorDto })
  @ApiResponse({ status: 403, type: ApiHttpErrorDto })
  @ApiResponse({
    status: 404,
    type: ApiHttpErrorDto,
    description: "ORDER_NOT_FOUND",
  })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description: "ORDER_STAGE_CONFLICT",
  })
  async cancel(
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @CurrentAuth() auth: CurrentAuthData,
    @Req() request: RequestWithId,
  ): Promise<CustomerOrderV3Dto> {
    if (
      !isOrderUuid(orderId) ||
      (body !== undefined &&
        (!isOrderRequestObject(body) || Object.keys(body).length !== 0))
    ) {
      throw new HttpException(
        {
          code: "VALIDATION_ERROR",
          message: "Параметры отмены заказа недопустимы.",
          details: null,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const requestId = request.requestId;

    if (requestId === undefined) {
      throw new Error("Missing request identity");
    }

    try {
      const order = await this.cancelCustomerOrder.execute({
        customerId: auth.userId,
        orderId,
        occurredAt: this.clock.now(),
        requestId,
      });

      return toCustomerDto(order);
    } catch (error) {
      throwOrderCommandHttpError(error);
    }
  }

  @Get("active")
  @Header("Cache-Control", "no-store")
  @ApiQuery({
    name: "tracked",
    required: false,
    type: String,
    description:
      "Идентификаторы ранее активных заказов через запятую. Включает их конечные статусы.",
  })
  @ApiResponse({ status: 200, type: CustomerOrderV3ResponseDto, isArray: true })
  @ApiResponse({ status: 400, type: ApiHttpErrorDto })
  async active(
    @CurrentAuth() auth: CurrentAuthData,
    @Query("tracked") tracked?: unknown,
  ): Promise<CustomerOrderV3Dto[]> {
    if (tracked !== undefined && typeof tracked !== "string") {
      invalid();
    }

    const ids = tracked?.split(",") ?? [];

    if (!ids.every(isOrderUuid)) {
      invalid();
    }

    const orders = await this.activeOrders.list(auth.userId, ids);

    return orders.map(toCustomerDto);
  }

  @Get("active-count")
  @Header("Cache-Control", "no-store")
  @ApiResponse({ status: 200, type: CustomerActiveOrderCountResponseDto })
  async activeCount(
    @CurrentAuth() auth: CurrentAuthData,
  ): Promise<CustomerActiveOrderCountDto> {
    return { count: await this.activeOrders.count(auth.userId) };
  }

  @Get("pickup-slots")
  @Header("Cache-Control", "no-store")
  @ApiResponse({ status: 200, type: CustomerPickupSlotsDto })
  async pickupSlots(): Promise<CustomerPickupSlotsDto> {
    const result = await this.getPickupSlots.execute();

    return {
      ...result,
      slots: result.slots.map((slot) => ({
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        available: slot.available,
      })),
    };
  }

  @Get(":orderId")
  @ApiResponse({ status: 200, type: CustomerOrderV3ResponseDto })
  async details(
    @Param("orderId") orderId: string,
    @CurrentAuth() auth: CurrentAuthData,
  ): Promise<CustomerOrderV3Dto> {
    assertUuid(orderId);

    return toCustomerDto(await this.readCustomerOrder(auth.userId, orderId));
  }

  @Post()
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    schema: { type: "string", format: "uuid" },
  })
  @ApiResponse({ status: 201, type: OrderV3ResponseDto })
  @ApiResponse({
    status: 403,
    type: ApiHttpErrorDto,
    description: "ACCESS_DENIED or CUSTOMER_ORDER_BLOCKED for a new order.",
  })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description:
      "IDEMPOTENCY_KEY_REUSED, PICKUP_SLOT_UNAVAILABLE or ORDER_CAPACITY_UNAVAILABLE: current Moscow service day has no free pickup slot.",
  })
  create(
    @Body() body: CreateOrderV3Dto,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @CurrentAuth() auth: CurrentAuthData,
  ): Promise<OrderV3Dto> {
    assertBody(body);
    assertUuid(idempotencyKey);

    return this.execute(body, idempotencyKey, auth.userId);
  }

  @Post(":orderId/repeat")
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    schema: { type: "string", format: "uuid" },
  })
  @ApiResponse({ status: 201, type: OrderV3ResponseDto })
  @ApiResponse({
    status: 403,
    type: ApiHttpErrorDto,
    description: "ACCESS_DENIED or CUSTOMER_ORDER_BLOCKED for a new order.",
  })
  @ApiResponse({
    status: 409,
    type: ApiHttpErrorDto,
    description:
      "IDEMPOTENCY_KEY_REUSED, PICKUP_SLOT_UNAVAILABLE or ORDER_CAPACITY_UNAVAILABLE: current Moscow service day has no free pickup slot.",
  })
  async repeat(
    @Param("orderId") orderId: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @CurrentAuth() auth: CurrentAuthData,
  ): Promise<OrderV3Dto> {
    assertUuid(orderId);
    assertUuid(idempotencyKey);

    const source = await this.readCustomerOrder(auth.userId, orderId);
    const body: CreateOrderV3Body = {
      expectedTotal: source.total,
      items: source.snapshot.map((item) => ({
        productId: item.productId,
        ...(item.priceChoiceId === null
          ? {}
          : { priceChoiceId: item.priceChoiceId }),
        modifierOptionIds: item.modifiers.map(
          (modifier) => modifier.modifierOptionId,
        ),
        quantity: item.quantity,
      })),
    };

    return this.execute(body, idempotencyKey, auth.userId);
  }

  private async readCustomerOrder(
    customerId: string,
    orderId: string,
  ): Promise<CustomerOrder> {
    try {
      return await this.getOrders.detailsForCustomer(customerId, orderId);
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

  private async execute(
    body: CreateOrderV3Body,
    idempotencyKey: string,
    customerId: string,
  ): Promise<OrderV3Dto> {
    try {
      const { order } = await this.createOrder.execute({
        customerId,
        idempotencyKey,
        request: {
          total: body.expectedTotal,
          comment: body.comment?.trim() || undefined,
          ...(body.pickupSlotStart === undefined
            ? {}
            : { pickupSlotStart: body.pickupSlotStart }),
          items: body.items.map((item) => ({
            productId: item.productId,
            priceChoiceId: item.priceChoiceId ?? null,
            modifierOptionIds: item.modifierOptionIds,
            quantity: item.quantity,
          })),
        },
      });

      return toOrderDto(order);
    } catch (error) {
      throwOrderError(error);
    }
  }
}

function toOrderDto(order: StoredOrder): OrderV3Dto {
  return {
    ...toOrderMetadataDto(order),
    id: order.id,
    number: order.number,
    stage: order.stage,
    total: order.total,
    items: order.items.map(toOrderV3ItemDto),
  };
}

function toCustomerDto(order: CustomerOrder): CustomerOrderV3Dto {
  return {
    ...toOrderDto({ ...order, items: order.snapshot }),
    createdAt: order.createdAt.toISOString(),
  };
}

function assertBody(body: unknown): asserts body is CreateOrderV3Body {
  if (!isOrderRequestObject(body)) {
    invalid();
  }

  if (
    "pickupSlotStart" in body &&
    !isCanonicalTimestamp(body.pickupSlotStart)
  ) {
    invalid();
  }

  if (
    body.comment !== undefined &&
    (typeof body.comment !== "string" ||
      body.comment.includes("\u0000") ||
      Array.from(body.comment).length > maximumOrderCommentLength)
  ) {
    invalid();
  }

  const expectedTotal = body.expectedTotal;
  const items = body.items;

  if (
    typeof expectedTotal !== "number" ||
    !Number.isInteger(expectedTotal) ||
    expectedTotal < 0 ||
    !Array.isArray(items) ||
    items.length === 0 ||
    items.some((item) => !isItem(item))
  ) {
    invalid();
  }
}

function isItem(value: unknown): boolean {
  if (!isOrderRequestObject(value)) {
    return false;
  }

  const quantity = value.quantity;

  return (
    isOrderUuid(value.productId) &&
    (value.priceChoiceId === undefined || isOrderUuid(value.priceChoiceId)) &&
    Array.isArray(value.modifierOptionIds) &&
    value.modifierOptionIds.every(isOrderUuid) &&
    new Set(value.modifierOptionIds).size === value.modifierOptionIds.length &&
    typeof quantity === "number" &&
    Number.isInteger(quantity) &&
    quantity >= minimumOrderItemQuantity
  );
}

function assertUuid(value: unknown): asserts value is string {
  if (!isOrderUuid(value)) {
    invalid();
  }
}

function invalid(): never {
  throw new HttpException(
    {
      code: "VALIDATION_ERROR",
      message: "Состав заказа недопустим.",
      details: null,
    },
    HttpStatus.BAD_REQUEST,
  );
}

function throwOrderError(error: unknown): never {
  if (!(error instanceof OrderDomainError)) {
    throw error;
  }

  if (error instanceof OrderTotalChangedError) {
    throw new HttpException(
      {
        code: error.code,
        message: error.message,
        details: { total: error.total },
      },
      HttpStatus.BAD_REQUEST,
    );
  }

  if (error instanceof MenuItemUnavailableError) {
    throw new HttpException(
      {
        code: error.code,
        message: error.message,
        details: { itemId: error.itemId },
      },
      HttpStatus.BAD_REQUEST,
    );
  }

  if (error instanceof CustomerOrderBlockedError) {
    throw new HttpException(
      { code: error.code, message: error.message, details: null },
      HttpStatus.FORBIDDEN,
    );
  }

  if (error instanceof OrderIntakeClosedError) {
    throw new HttpException(
      { code: error.code, message: error.message, details: null },
      HttpStatus.BAD_REQUEST,
    );
  }

  if (error instanceof OrderValidationError) {
    invalid();
  }

  if (
    error instanceof IdempotencyKeyReusedError ||
    error instanceof OrderCapacityUnavailableError ||
    error instanceof PickupSlotUnavailableError
  ) {
    throw new HttpException(
      { code: error.code, message: error.message, details: null },
      HttpStatus.CONFLICT,
    );
  }

  throw error;
}
