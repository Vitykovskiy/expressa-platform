import { serviceTimeZone } from "../../../shared/service-time.constants";
import type { OrderStage } from "../orders.types";
import type { OrderPresentationStage } from "./OrderCard.types";

export const SOURCE_ORDER_STAGES: Readonly<
  Record<OrderStage, OrderPresentationStage>
> = {
  CREATED: "created",
  // Карточка объединяет две стадии; в списке статусов они видны отдельно.
  ACCEPTED: "confirmed",
  PREPARING: "confirmed",
  READY: "ready",
  ISSUED: "closed",
};

// Часовой пояс браузера не сдвигает окно получения.
export const ORDER_TIME_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: serviceTimeZone,
});

export const ORDER_DATE_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: serviceTimeZone,
});

export const ORDER_PRICE_FORMAT = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export const STAFF_PHONE_LABEL = /^\+7\d{10}$/u;
