export const routePaths = {
  authCode: "/auth/code",
  authPhone: "/auth/phone",
  authName: "/auth/name",
  home: "/",
  cart: "/cart",
  checkoutPickup: "/checkout/pickup",
  orders: "/orders",
} as const;

export const expiredOtpQueryReason = "expired";
export const limitedOtpQueryReason = "limited";
