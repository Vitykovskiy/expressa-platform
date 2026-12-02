import { createRouter, createWebHistory } from "vue-router";
import OrdersRoute from "../modules/orders/OrdersRoute.vue";
import AvailabilityPage from "../modules/availability/AvailabilityPage.vue";
import CatalogPage from "../modules/catalog/CatalogPage.vue";
import UsersRoute from "../modules/users/UsersRoute.vue";
import SettingsRoute from "../modules/settings/SettingsRoute.vue";

import AuthPage from "../modules/auth/AuthPage.vue";
import { SKELETON_SHAPES } from "../shared/ui/operations/OperationsSkeleton.constants";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/login",
      name: "login",
      component: AuthPage,
      meta: { title: "Вход для сотрудников" },
    },
    {
      path: "/",
      redirect: (to) => {
        const query = { ...to.query };

        delete query.section;

        return { name: "orders", query, hash: to.hash };
      },
    },
    {
      path: "/orders",
      name: "orders",
      component: OrdersRoute,
      meta: {
        title: "Заказы",
        administratorOnly: false,
        skeleton: SKELETON_SHAPES.cards,
      },
    },
    {
      path: "/availability",
      name: "availability",
      component: AvailabilityPage,
      meta: {
        title: "Доступность",
        administratorOnly: false,
        skeleton: SKELETON_SHAPES.rows,
      },
    },
    {
      path: "/catalog",
      name: "catalog",
      component: CatalogPage,
      meta: {
        title: "Меню",
        administratorOnly: true,
        skeleton: SKELETON_SHAPES.rows,
      },
    },
    {
      path: "/users",
      name: "users",
      component: UsersRoute,
      meta: {
        title: "Пользователи",
        administratorOnly: true,
        skeleton: SKELETON_SHAPES.rows,
      },
    },
    {
      path: "/settings",
      name: "settings",
      component: SettingsRoute,
      meta: {
        title: "Настройки",
        administratorOnly: true,
        skeleton: SKELETON_SHAPES.fields,
      },
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: { name: "orders", query: {}, hash: "" },
    },
  ],
});
