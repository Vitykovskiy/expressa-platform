import type { InjectionKey } from "vue";

export const activeOrderCountRefreshKey: InjectionKey<
  (count?: number) => void
> = Symbol("active-order-count-refresh");
