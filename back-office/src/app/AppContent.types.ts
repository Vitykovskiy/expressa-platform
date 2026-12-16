import type { StaffSession } from "../modules/session/session.types";

export interface AppContentProps {
  readonly session: StaffSession;
}

export interface AppContentEmits {
  logout: [];
  sessionExpired: [];
}

export interface CustomerPanelOpening {
  readonly customerId: string;
  readonly trigger: globalThis.HTMLButtonElement;
}
