export const orderPageStageLabels = {
  CREATED: "Оформлен",
  ACCEPTED: "Заказ принят бариста",
  PREPARING: "Готовим заказ",
  READY: "Заказ готов к выдаче",
  ISSUED: "Заказ выдан",
} as const;

export const orderPageMessages = {
  unavailable: "Заказ недоступен.",
  loadFailed: "Не удалось загрузить заказ.",
  retryHint: "Попробуйте загрузить его ещё раз.",
  refreshFailed: "Не удалось обновить заказ.",
} as const;

export const orderPollingIntervalMs = 10_000;
