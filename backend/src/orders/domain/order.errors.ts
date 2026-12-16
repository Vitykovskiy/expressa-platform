import type { OrderErrorCode } from "./order.types";

export abstract class OrderDomainError extends Error {
  abstract readonly code: OrderErrorCode;
}

export class OrderIntakeClosedError extends OrderDomainError {
  readonly code = "ORDER_INTAKE_CLOSED";

  constructor() {
    super("Приём новых заказов выключен.");
  }
}

export class CustomerOrderBlockedError extends OrderDomainError {
  readonly code = "CUSTOMER_ORDER_BLOCKED";

  constructor() {
    super("Не удалось оформить заказ. Закажите на кассе.");
  }
}

export class OrderValidationError extends OrderDomainError {
  readonly code = "VALIDATION_ERROR";

  constructor() {
    super("Состав заказа недопустим.");
  }
}

export class MenuItemUnavailableError extends OrderDomainError {
  readonly code = "MENU_ITEM_UNAVAILABLE";

  constructor(readonly itemId: string) {
    super("Позиция меню недоступна.");
  }
}

export class OrderTotalChangedError extends OrderDomainError {
  readonly code = "ORDER_TOTAL_CHANGED";

  constructor(readonly total: number) {
    super("Итоговая сумма заказа изменилась.");
  }
}

export class IdempotencyKeyReusedError extends OrderDomainError {
  readonly code = "IDEMPOTENCY_KEY_REUSED";
  constructor() {
    super("Ключ идемпотентности уже использован с другим запросом.");
  }
}

export class OrderCapacityUnavailableError extends OrderDomainError {
  readonly code = "ORDER_CAPACITY_UNAVAILABLE";
  constructor() {
    super("На сегодня нет свободного времени получения заказа.");
  }
}

export class PickupSlotUnavailableError extends OrderDomainError {
  readonly code = "PICKUP_SLOT_UNAVAILABLE";
  constructor() {
    super("Выбранное время больше недоступно. Выберите другое.");
  }
}
