import type { RouteLocationRaw } from "vue-router";

export interface OperationsButtonProps {
  readonly label: string;
  readonly accessibleLabel?: string;
  readonly kind?: "primary" | "secondary" | "destructive" | "ghost";
  readonly disabled?: boolean;
  readonly type?: "button" | "submit";
  readonly compact?: boolean;
  readonly form?: string;
  readonly to?: RouteLocationRaw | undefined;
}

export interface OperationsButtonEmits {
  click: [event: MouseEvent];
}
