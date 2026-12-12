import type { InjectionKey } from "vue";

export const activeOrderCountRefreshKey: InjectionKey<() => void> = Symbol(
  "active-order-count-refresh",
);
