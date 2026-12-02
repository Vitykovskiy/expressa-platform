import type { InjectionKey, Ref } from "vue";

export const ONLINE_STATUS: InjectionKey<Readonly<Ref<boolean>>> = Symbol(
  "expressa-online-status",
);
