import type { MembershipContext } from "./auth.types";

export function hasStaffAccess(identity: MembershipContext): boolean {
  return (
    identity.context === "staff" && identity.employee?.accessEnabled === true
  );
}

export function hasCustomerOrStaffAccess(identity: MembershipContext): boolean {
  return identity.context === "customer" || hasStaffAccess(identity);
}
