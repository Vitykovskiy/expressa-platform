import type { EmployeePresentation } from "./Users.types";

export interface UserRowProps {
  readonly user: EmployeePresentation;
}

export interface UserRowEmits {
  role: [userId: string, trigger: globalThis.HTMLButtonElement | null];
  access: [userId: string, trigger: globalThis.HTMLButtonElement | null];
}
