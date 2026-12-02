import type { StaffSession } from "../modules/session/session.types";

export interface AppContentProps {
  readonly session: StaffSession;
}

export interface AppContentEmits {
  logout: [];
  sessionExpired: [];
}
