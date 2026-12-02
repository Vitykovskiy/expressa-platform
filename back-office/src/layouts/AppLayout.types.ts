import type { AppSection } from "../shared/navigation.types";
import type { AppNavigationItem } from "./AppNavigation.types";

export interface AppLayoutHandle {
  focusAccountTrigger(opener: globalThis.HTMLButtonElement | null): void;
}

export interface AppLayoutProps {
  readonly administrator: boolean;
  readonly section: AppSection | null;
  readonly navigation: readonly AppNavigationItem[];
  readonly notificationOrder: string | null;
  readonly notificationMessage: string;
  readonly navigationBusy: boolean;
}

export interface AppLayoutEmits {
  showAccount: [event: MouseEvent];
  openNotification: [];
}

export interface AppLayoutSlots {
  default(): unknown;
}
