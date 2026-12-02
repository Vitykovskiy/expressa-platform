export const userRoles = ["customer", "barista", "administrator"] as const;

export const rolePolicies = [
  "CustomerContext",
  "Customer",
  "CustomerOrStaff",
  "Staff",
  "Administrator",
] as const;
