import type { RouteLocationRaw } from "vue-router";

export type UiBtnType = "button" | "submit" | "reset";
export type UiBtnNavigationDirection = "back" | "forward";

export interface UiBtnProps {
  disabled?: boolean;
  emptyState?: boolean;
  loading?: boolean;
  navigation?: boolean;
  navigationDirection?: UiBtnNavigationDirection;
  type?: UiBtnType;
  to?: RouteLocationRaw;
}

export interface UiBtnEmits {
  click: [event: MouseEvent];
}
