import type { userRoles } from "./auth.constants";

export type UserRole = (typeof userRoles)[number];

export type RolePolicy =
  | "CustomerContext"
  | "Customer"
  | "CustomerOrStaff"
  | "Staff"
  | "Administrator";

export type OtpChallenge = {
  expiresAt: Date;
  consumedAt: Date | null;
  sentAt: Date;
  attempts: number;
};

export type AuthContext = "customer" | "staff";
export type StaffRole = "barista" | "administrator";
export type CustomerMembership = { registeredAt: Date };
export type EmployeeMembership = { role: StaffRole; accessEnabled: boolean };
export type AuthIdentity = {
  context: AuthContext;
  customer: CustomerMembership | null;
  employee: EmployeeMembership | null;
};

export type MembershipContext = Pick<AuthIdentity, "context" | "employee">;
