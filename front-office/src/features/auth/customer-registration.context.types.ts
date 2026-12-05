import type { ComputedRef } from "vue";

export type CustomerRegistrationContext = {
  accountId: ComputedRef<string | null>;
  generation: ComputedRef<number>;
  phone: ComputedRef<string>;
  pending: ComputedRef<boolean>;
  complete(name: string, isPageMounted: () => boolean): Promise<boolean>;
  captureOperation(): () => boolean;
};
