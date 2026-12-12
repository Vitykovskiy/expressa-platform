import type { OperationsFormState } from "../../../shared/ui/operations/operations-form-state.types";
import type { EmployeeRole } from "../users.types";

export type UsersFilter = "all" | EmployeeRole | "blocked";

export interface EmployeePresentation {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly initials: string;
  readonly role: EmployeeRole;
  readonly workUnavailable: boolean;
  readonly accountBlocked: boolean;
  readonly canManage: boolean;
}

export interface CreateUserInput {
  name: string;
  phone: string;
  role: EmployeeRole;
}

export type UsersDialog =
  | { readonly kind: "create"; readonly draft: Readonly<CreateUserInput> }
  | {
      readonly kind: "role" | "block" | "unblock";
      readonly user: EmployeePresentation;
      readonly selectedRole: EmployeeRole;
    }
  | CustomerBlockDraft;

export interface CustomerBlockDraft {
  readonly kind: "customer-block";
  readonly customer: CustomerPresentation;
  readonly reason: string;
}

export interface CustomerBlockDialogProps extends EmployeeFormProps {
  readonly draft: CustomerBlockDraft;
}

export interface CustomerBlockDialogEmits {
  close: [];
  submit: [];
  updateReason: [reason: string];
}

export interface EmployeeDraftErrors {
  readonly name: string;
  readonly phone: string;
}

export interface EmployeeFormProps {
  readonly formState: OperationsFormState;
  readonly canSubmit: boolean;
}

export interface AddUserDialogProps extends EmployeeFormProps {
  readonly draft: Readonly<CreateUserInput>;
  readonly errors: EmployeeDraftErrors | null;
}

export interface AddUserDialogEmits {
  close: [];
  submit: [];
  updateDraft: [input: CreateUserInput];
}

export interface UserAccessDialogProps extends EmployeeFormProps {
  readonly kind: "role" | "block" | "unblock";
  readonly user: EmployeePresentation;
  readonly selectedRole: EmployeeRole;
}

export interface UserAccessDialogEmits {
  close: [];
  submit: [];
  selectRole: [role: EmployeeRole];
}

export interface CustomerPresentation {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly initials: string;
  readonly blocked: boolean;
}
