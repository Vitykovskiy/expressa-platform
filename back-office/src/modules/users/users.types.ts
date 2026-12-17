import type { AccessTokenSource } from "../../shared/api/request.types";

export type EmployeeRole = "barista" | "administrator";

export interface EmployeeDto {
  readonly id: string;
  readonly name: string | null;
  readonly phoneE164: string;
  readonly role: EmployeeRole;
  readonly accessEnabled: boolean;
  readonly accountBlocked: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Employee {
  readonly id: string;
  readonly name: string | null;
  readonly phone: string;
  readonly role: EmployeeRole;
  readonly accessEnabled: boolean;
  readonly accountBlocked: boolean;
}

export interface EmployeesQuery {
  readonly search: string;
  readonly role?: EmployeeRole;
  readonly blocked?: boolean;
}

export interface UsersContext {
  readonly identityId: string;
  readonly role: EmployeeRole;
  readonly accessToken: AccessTokenSource;
}

export type EmployeeCommand =
  | {
      readonly kind: "create";
      readonly name: string;
      readonly phoneE164: string;
      readonly role: EmployeeRole;
    }
  | { readonly kind: "role"; readonly id: string; readonly role: EmployeeRole }
  | { readonly kind: "access"; readonly id: string; readonly enabled: boolean };

export interface UsersCommandRequest {
  readonly path: string;
  readonly method: "POST" | "PATCH";
  readonly body:
    | {
        readonly name: string;
        readonly phoneE164: string;
        readonly role: EmployeeRole;
      }
    | { readonly role: EmployeeRole }
    | { readonly enabled: boolean }
    | { readonly blocked: true; readonly reason: string }
    | { readonly blocked: false };
  readonly expectedStatus: 200 | 201;
}

type DirectoryReadFailure = {
  readonly kind: "failed" | "session-expired" | "cancelled";
};

export type DirectoryReadResponse =
  { readonly kind: "received"; readonly body: unknown } | DirectoryReadFailure;

export type EmployeesReadOutcome =
  | { readonly kind: "loaded"; readonly employees: readonly Employee[] }
  | DirectoryReadFailure;

export type UsersCommandOutcome =
  | { readonly kind: "confirmed" }
  | { readonly kind: "rejected"; readonly message: string }
  | { readonly kind: "failed" | "session-expired" };

export interface CustomerDto {
  readonly id: string;
  readonly name: string;
  readonly phoneE164: string;
  readonly registeredAt: string;
  readonly blocked: boolean;
}

export interface CustomerBlockEvent {
  readonly action: "blocked" | "unblocked";
  readonly occurredAt: string;
  readonly actorName: string | null;
  readonly actorPhoneE164: string;
  readonly reason: string | null;
  readonly currentBlock: boolean;
}

export type CustomerOrderStage =
  "CREATED" | "ACCEPTED" | "PREPARING" | "READY" | "ISSUED";

export interface CustomerOrderItem {
  readonly productName: string;
  readonly quantity: number;
  readonly lineTotal: number;
}

export interface CustomerOrder {
  readonly id: string;
  readonly number: string;
  readonly createdAt: string;
  readonly stage: CustomerOrderStage;
  readonly total: number;
  readonly rejected: boolean;
  readonly items: readonly CustomerOrderItem[];
}

export interface CustomerOrderPage {
  readonly orders: readonly CustomerOrder[];
  readonly nextCursor: string | null;
}

export type CustomerOrdersOutcome =
  | { readonly kind: "loaded"; readonly page: CustomerOrderPage }
  | { readonly kind: "failed" | "session-expired" | "cancelled" };

export interface CustomerDetailsDto extends CustomerDto {
  readonly blockReason: string | null;
  readonly history: readonly CustomerBlockEvent[];
}

export interface Customer {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly blocked: boolean;
}

export interface CustomerDetails extends Customer {
  readonly registeredAt: string;
  readonly blockReason: string | null;
  readonly history: readonly CustomerBlockEvent[];
}

export type CustomerBlockCommand = {
  readonly kind: "customer-block";
  readonly id: string;
} & (
  | { readonly blocked: true; readonly reason: string }
  | { readonly blocked: false }
);

export type UsersCommand = EmployeeCommand | CustomerBlockCommand;

export type CustomersReadOutcome =
  | { readonly kind: "loaded"; readonly customers: readonly Customer[] }
  | DirectoryReadFailure;

export type CustomerDetailsOutcome =
  | { readonly kind: "loaded"; readonly customer: CustomerDetails }
  | { readonly kind: "missing" | "failed" | "session-expired" | "cancelled" };

export type UsersTab = "employees" | "customers";
