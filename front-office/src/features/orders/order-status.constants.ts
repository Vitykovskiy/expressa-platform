import { serviceTimeZone } from "@/shared/lib/service-time.constants";
import type { CustomerOrderStage } from "@/shared/api/orders.api.types";

export const datedOrderNumberPattern = /^\d{8}-(\d{3})$/;
export const orderStatusPollingIntervalMs = 10_000;

export const orderCreationDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: serviceTimeZone,
});

export const orderStageLabels = {
  CREATED: "Оформлен",
  ACCEPTED: "Заказ принят бариста",
  PREPARING: "Готовим заказ",
  READY: "Заказ готов к выдаче",
  ISSUED: "Заказ выдан",
} satisfies Record<CustomerOrderStage, string>;

export const orderStageHints = {
  CREATED: "Ожидаем подтверждения бариста.",
  ACCEPTED: "Бариста принял заказ.",
  PREPARING: "Готовим заказ.",
  READY: "Можно забрать заказ на кассе.",
  ISSUED: "Заказ выдан.",
} satisfies Record<CustomerOrderStage, string>;

export const orderStatusMessages = {
  rejected: "Заказ отменён",
  pickupUnassigned: "Время получения не задано",
} as const;
