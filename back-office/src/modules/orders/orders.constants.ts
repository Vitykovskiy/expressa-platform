import type { OrderStage, OrdersView, OrderAction } from "./orders.types";

export const ORDERS_ENDPOINT = "/api/v3/backoffice/orders";
export const ORDERS_POLL_INTERVAL = 5000;
export const ORDER_SLOT_DURATION = 600000;
export const ORDER_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const ORDER_PHONE = /^\+[1-9]\d{6,14}$/;
export const ORDER_ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
export const ORDER_STAGES: readonly OrderStage[] = [
  "CREATED",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "ISSUED",
];
export const ORDER_STAGE_INDEX = {
  CREATED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  READY: 3,
  ISSUED: 4,
} as const;
export const ORDER_STAGE_LABELS = {
  CREATED: "Новый",
  ACCEPTED: "Подтверждён",
  PREPARING: "Готовится",
  READY: "Готов",
  ISSUED: "Выдан",
} as const;
export const ORDER_STAGE_VIEWS: Readonly<Record<OrderStage, OrdersView>> = {
  CREATED: "new",
  ACCEPTED: "confirmed",
  PREPARING: "confirmed",
  READY: "ready",
  ISSUED: "all",
};
export const ORDER_ACTION_STAGES: Readonly<
  Record<Exclude<OrderAction, "reject">, OrderStage>
> = {
  accept: "ACCEPTED",
  ready: "READY",
  issue: "ISSUED",
};
export const ORDER_ACTION_PATHS = {
  accept: "/api/v2/backoffice/orders",
  ready: ORDERS_ENDPOINT,
  reject: ORDERS_ENDPOINT,
  issue: "/api/v2/backoffice/orders",
} as const;
export const ORDER_ACTION_ALLOWED_STAGES: Readonly<
  Record<OrderAction, readonly OrderStage[]>
> = {
  accept: ["CREATED"],
  reject: ["CREATED", "ACCEPTED", "PREPARING", "READY"],
  ready: ["ACCEPTED", "PREPARING"],
  issue: ["READY"],
};
export const ORDER_MESSAGES = {
  readFailed: "Не удалось прочитать заказы.",
  detailFailed: "Не удалось загрузить заказ. Можно повторить чтение.",
  notFound: "Заказ не найден.",
  invalidAddress:
    "Неверный адрес заказа. Исправьте параметры number, stage или order.",
  missingName: "Без имени",
  missingPickup: "Время не задано",
} as const;

export const ORDER_WRITE_ERRORS = {
  conflict: "Заказ уже изменился. Обновите список заказов.",
  "not-found": "Заказ не найден. Обновите список заказов.",
} as const;

export const ORDER_CANCEL_ACTION_LABEL = "Отменить заказ";

export const ORDER_ACTION_MESSAGES = {
  accept: {
    success: "Заказ подтверждён.",
    error: "Не удалось подтвердить заказ. Попробуйте ещё раз.",
  },
  ready: {
    success: "Заказ готов к выдаче.",
    error: "Не удалось отметить готовность. Попробуйте ещё раз.",
  },
  issue: {
    success: "Заказ выдан.",
    error: "Не удалось выдать заказ. Попробуйте ещё раз.",
  },
  reject: {
    success: "Заказ отменён.",
    error: "Не удалось отменить заказ. Попробуйте ещё раз.",
  },
} as const satisfies Readonly<
  Record<OrderAction, { readonly success: string; readonly error: string }>
>;
