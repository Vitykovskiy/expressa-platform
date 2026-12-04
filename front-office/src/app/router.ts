import { useCheckoutStore } from "@/features/checkout/checkout.store";
import {
  createRouter,
  createWebHistory,
  type NavigationGuard,
} from "vue-router";

import AuthCodePage from "../pages/AuthCodePage.vue";
import AuthPhonePage from "../pages/AuthPhonePage.vue";
import AuthNamePage from "../pages/AuthNamePage.vue";
import PickupSlotPage from "../pages/PickupSlotPage.vue";
import CartPage from "../pages/CartPage.vue";
import MenuPage from "../pages/MenuPage.vue";
import OrderPage from "../pages/OrderPage.vue";
import OrdersPage from "../pages/OrdersPage.vue";
import {
  expiredOtpQueryReason,
  routePaths,
} from "@/shared/config/customer-routes.constants";
import { getSessionDependencies } from "@/entities/customer/model/session.store.dependencies";
import { useSessionStore } from "@/entities/customer/model/session.store";
import {
  getSafeAuthReturnQuery,
  getSafeAuthReturnTo,
} from "../shared/lib/auth-return";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: MenuPage, meta: { title: "Меню" } },
    { path: "/cart", component: CartPage, meta: { title: "Корзина" } },
    {
      path: "/checkout/pickup",
      component: PickupSlotPage,
      meta: { requiresCustomer: true, title: "Время получения" },
    },
    {
      path: "/auth/phone",
      component: AuthPhonePage,
      meta: { title: "Вход по телефону" },
    },
    {
      path: "/auth/code",
      component: AuthCodePage,
      meta: { title: "Подтверждение кода" },
    },
    {
      path: "/auth/name",
      component: AuthNamePage,
      meta: { requiresCustomer: true, title: "Ваше имя" },
    },
    {
      path: "/orders/:id",
      component: OrderPage,
      meta: { requiresCustomer: true, title: "Заказ" },
    },
    {
      path: "/orders",
      component: OrdersPage,
      meta: { requiresCustomer: true, title: "История заказов" },
    },
  ],
});

const customerNavigationGuard: NavigationGuard = async (to) => {
  const sessionStore = useSessionStore();
  const destinationPath = to.matched.at(-1)?.path ?? to.path;
  // Неизвестный результат нельзя превратить в другую корзину до повтора того же заказа.
  const checkout = useCheckoutStore();

  if (
    checkout.attempt !== null &&
    to.path !== routePaths.checkoutPickup &&
    to.path !== routePaths.cart &&
    !to.path.startsWith("/auth/")
  ) {
    return routePaths.checkoutPickup;
  }

  const isAuthDestination =
    destinationPath === routePaths.authPhone ||
    destinationPath === routePaths.authCode ||
    destinationPath === routePaths.authName;
  const needsRegistration = isAuthDestination || to.meta.requiresCustomer;

  if (needsRegistration && sessionStore.status === "unknown") {
    await sessionStore.bootstrap();
  }

  if (
    sessionStore.status === "authenticated" &&
    sessionStore.currentUser !== null
  ) {
    if (sessionStore.needsCustomerRegistration) {
      if (needsRegistration && destinationPath !== routePaths.authName) {
        return {
          path: routePaths.authName,
          query: isAuthDestination
            ? getSafeAuthReturnQuery(to.query.returnTo)
            : { returnTo: to.fullPath },
        };
      }
    } else if (isAuthDestination) {
      return getSafeAuthReturnTo(to.query.returnTo) ?? routePaths.home;
    }
  }

  if (
    destinationPath === routePaths.authName &&
    sessionStore.status === "anonymous"
  ) {
    return {
      path: routePaths.authPhone,
      query: getSafeAuthReturnQuery(to.query.returnTo),
    };
  }

  if (destinationPath === routePaths.authCode) {
    const expiresAt = sessionStore.otpExpiresAt;
    const isOtpExpired =
      expiresAt !== null && getSessionDependencies().now() >= expiresAt;

    if (expiresAt === null || isOtpExpired) {
      const returnTo = getSafeAuthReturnTo(to.query.returnTo);

      return {
        path: routePaths.authPhone,
        query: {
          returnTo,
          reason: isOtpExpired ? expiredOtpQueryReason : undefined,
        },
      };
    }
  }

  if (!to.meta.requiresCustomer || sessionStore.status !== "anonymous") {
    return true;
  }

  return { path: routePaths.authPhone, query: { returnTo: to.fullPath } };
};

router.beforeEach(customerNavigationGuard);
