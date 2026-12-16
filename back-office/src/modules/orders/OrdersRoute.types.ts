import type { LocationQuery } from "vue-router";
import type { OrdersContext } from "./orders.types";

export interface OrdersRouteProps {
  readonly context: OrdersContext;
  readonly query: LocationQuery;
  readonly canOpenCustomer: boolean;
}

export interface OrdersRouteEmits {
  sessionExpired: [];
  openCustomer: [id: string, trigger: globalThis.HTMLButtonElement];
}
