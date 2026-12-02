import type { ComputedRef, InjectionKey } from "vue";
import type { OperationsPageAccountActions } from "./OperationsPageHeader.types";

export const OPERATIONS_PAGE_ACCOUNT_ACTIONS: InjectionKey<
  ComputedRef<OperationsPageAccountActions>
> = Symbol("operations-page-account-actions");
