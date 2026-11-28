export const cartPageRoute = {
  authPhone: "/auth/phone",
  cart: "/cart",
  menu: "/",
  orders: "/orders",
} as const;

export const cartPageMessages = {
  invalidReconfirmedTotal:
    "Для повторного подтверждения требуется новый итог заказа.",
  menuReadFailed:
    "Не удалось проверить доступность товаров. Обновите страницу.",
} as const;
