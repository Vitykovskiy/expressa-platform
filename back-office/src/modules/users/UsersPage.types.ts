import type { EmployeeRole } from "./users.types";
import type {
  CreateUserInput,
  UsersDialog,
  EmployeeDraftErrors,
  EmployeeFormProps,
} from "./components/Users.types";
import type {
  UsersContentEmits,
  UsersContentProps,
} from "./components/UsersContent.types";

export interface UsersPageProps
  extends EmployeeFormProps, Omit<UsersContentProps, "dialogSuspended"> {
  readonly dialog: UsersDialog | null;
  readonly createErrors: EmployeeDraftErrors | null;
}

export interface UsersPageEmits extends Pick<
  UsersContentEmits,
  "update:tab" | "update:query" | "update:filter" | "retry"
> {
  submit: [];
  openCreate: [];
  openRole: [userId: string];
  openAccess: [userId: string];
  openCustomerBlock: [customerId: string];
  updateReason: [reason: string];
  closeDialog: [];
  updateDraft: [input: CreateUserInput];
  selectRole: [role: EmployeeRole];
}
