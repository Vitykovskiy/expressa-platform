import type { RouteLocationRaw } from "vue-router";

export interface OperationsButtonProps {
  readonly label: string;
  readonly kind?: "primary" | "secondary" | "destructive" | "ghost";
  readonly disabled?: boolean;
  readonly type?: "button" | "submit" | "reset";
  readonly compact?: boolean;
  readonly form?: string;
  readonly to?: RouteLocationRaw | undefined;
}

export interface OperationsButtonEmits {
  click: [event: MouseEvent];
}
