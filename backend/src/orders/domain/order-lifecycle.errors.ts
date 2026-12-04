export class OrderNotFoundError extends Error {
  readonly code = "ORDER_NOT_FOUND";
  constructor() {
    super("Заказ не найден.");
  }
}

export class OrderStageConflictError extends Error {
  readonly code = "ORDER_STAGE_CONFLICT";
  constructor() {
    super("Переход заказа недопустим на текущей стадии.");
  }
}
