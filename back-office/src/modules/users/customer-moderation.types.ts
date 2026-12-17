import type { AccessTokenSource } from "../../shared/api/request.types";
import type { CustomerBlockCommand, CustomerDetails } from "./users.types";

export interface CustomerModerationProps {
  readonly customerId: string;
  readonly accessToken: AccessTokenSource;
  readonly noticeScope: "orders" | "users";
}

export interface CustomerModerationEvents {
  readonly statusRead: (id: string, blocked: boolean) => void;
  readonly sessionExpired: () => void;
}

export interface CustomerModerationEmits {
  close: [];
  statusRead: [id: string, blocked: boolean];
  sessionExpired: [];
}

export type CustomerModerationRead =
  | { readonly kind: "loading" | "failed" | "missing" }
  | { readonly kind: "ready"; readonly customer: CustomerDetails };

export interface CustomerModerationWrite {
  readonly command: CustomerBlockCommand;
  readonly acknowledged: boolean;
}
