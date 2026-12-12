import type { AppNavigationProps } from "./AppNavigation.types";

export interface AppLayoutProps extends AppNavigationProps {
  readonly staffName: string | null;
}

export interface AppLayoutHandle {
  focusAccountTrigger(opener: globalThis.HTMLButtonElement | null): void;
}

export interface AppLayoutEmits {
  showAccount: [event: MouseEvent];
}

export interface AppLayoutSlots {
  default(): unknown;
}
