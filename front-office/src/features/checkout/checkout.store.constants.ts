import { maximumCartPositionQuantity } from "@/entities/customer/model/cart.store.constants";
import type { CheckoutState } from "./checkout.store.types";

export const maximumCommentLength = 300;
export const commentCounterThreshold = maximumCommentLength - 50;
export const checkoutStoreId = "checkout";
export const checkoutAttemptStorageKey = "expressa.checkout-attempt.v1";
export const checkoutAttemptKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export const checkoutStatuses = {
  error: "error",
  idle: "idle",
  reconfirmationRequired: "reconfirmation-required",
  submitting: "submitting",
  succeeded: "succeeded",
} as const;

export const checkoutErrorCodes = {
  capacityUnavailable: "ORDER_CAPACITY_UNAVAILABLE",
  customerOrderBlocked: "CUSTOMER_ORDER_BLOCKED",
  pickupUnavailable: "PICKUP_SLOT_UNAVAILABLE",
  intakeClosed: "ORDER_INTAKE_CLOSED",
  invalidCart: "INVALID_CART",
  itemUnavailable: "MENU_ITEM_UNAVAILABLE",
  network: "NETWORK_ERROR",
  totalChanged: "ORDER_TOTAL_CHANGED",
  unknown: "UNKNOWN_ERROR",
} as const;

export const checkoutMessages = {
  chooseRequiredOptions: "Выберите опции напитков в корзине.",
  customerOrderBlocked: "Не удалось оформить заказ. Закажите на кассе.",
  reducePositionQuantity: `Уменьшите количество до ${maximumCartPositionQuantity} единиц на позицию.`,
  menuReadFailed:
    "Не удалось проверить доступность товаров. Обновите страницу.",
  pickupUnavailable:
    "На это время уже нет свободных мест. Выберите другое время.",
  capacityUnavailable:
    "На сегодня нет свободного времени для получения заказа. Заказ не создан, корзина сохранена. Вернитесь к оформлению в другой рабочий день.",
  dependenciesNotConfigured: "Зависимости оформления не настроены.",
  intakeClosed: "Приём новых заказов сейчас закрыт.",
  invalidCart: "Корзина содержит позиции, которые нельзя оформить.",
  itemUnavailable: "Часть позиций недоступна для заказа. Проверьте корзину.",
  chooseSize:
    "Выбранный объём недоступен. Выберите другой объём или удалите напиток.",
  removeUnavailableItems:
    "Некоторые позиции сейчас недоступны. Удалите их, чтобы продолжить оформление.",
  productUnavailable: "Товар временно недоступен",
  pickupReadFailed: "Не удалось загрузить время получения заказа.",
  orderFailed: "Не удалось оформить заказ. Попробуйте ещё раз.",
  retryFailed:
    "Не удалось подтвердить заказ. Нажмите «Оформить заказ» ещё раз.",
  totalChanged: "Итог заказа изменился. Подтвердите заказ ещё раз.",
} as const;

export const initialCheckoutAttemptState: Omit<
  CheckoutState,
  "hasConfirmedPurchaseInDocument"
> = {
  rejectedPickupSlotStart: null,
  attempt: null,
  errorCode: null,
  errorMessage: null,
  confirmedPurchase: null,
  reconfirmedTotal: null,
  sessionRefreshRequired: false,
  status: checkoutStatuses.idle,
  submitPromise: null,
  unavailableCartItemIds: [],
};
