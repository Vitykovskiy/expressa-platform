import type { RouteLocationRaw } from "vue-router";

export interface OperationsScreenStateProps {
  readonly title?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly heading?: "h1" | "h2";
  readonly accessDenied?: boolean;
  readonly announce?: boolean;
  readonly actionLabel?: string;
  readonly actionTo?: RouteLocationRaw;
  readonly actionDisabled?: boolean;
  readonly readFailure?: OperationsReadFailure;
}

export type OperationsReadFailure = "offline" | "unavailable";
