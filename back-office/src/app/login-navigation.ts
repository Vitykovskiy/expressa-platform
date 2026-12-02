import type { LocationQueryValue, RouteLocationRaw, Router } from "vue-router";

/** В URL входа хранится только адрес рабочего раздела. Решение о роли принимает AppContent. */
export function resolveLoginReturn(
  router: Router,
  returnTo: LocationQueryValue | LocationQueryValue[] | undefined,
): RouteLocationRaw {
  if (
    typeof returnTo === "string" &&
    returnTo.startsWith("/") &&
    !returnTo.startsWith("//")
  ) {
    const target = router.resolve(returnTo);

    if (target.name && typeof target.meta.administratorOnly === "boolean") {
      return { name: target.name, query: target.query, hash: target.hash };
    }
  }

  return { name: "orders" };
}
