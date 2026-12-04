import type { UserRole } from "../src/auth/domain/auth.types";

export type StaffCommand = { phone: string; role: UserRole };
