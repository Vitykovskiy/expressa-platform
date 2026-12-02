import type { OperationsFormState } from "../../../shared/ui/operations/operations-form-state.types";

export type UserRole = "barista" | "administrator";
export type UsersFilter = "all" | "barista" | "administrator" | "blocked";

export interface EmployeePresentation {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly initials: string;
  readonly role: UserRole;
  readonly workUnavailable: boolean;
  readonly accountBlocked: boolean;
  readonly canChangeRole: boolean;
  readonly canChangeAccess: boolean;
}

export interface CreateUserInput {
  name: string;
  phone: string;
  role: UserRole;
}

export type UsersDialog =
  | { readonly kind: "create"; readonly draft: Readonly<CreateUserInput> }
  | {
      readonly kind: "role" | "block" | "unblock";
      readonly user: EmployeePresentation;
      readonly selectedRole: UserRole;
    };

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
  readonly selectedRole: UserRole;
}

export interface UserAccessDialogEmits {
  close: [];
  submit: [];
  selectRole: [role: UserRole];
}

export interface CustomerPresentation {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly initials: string;
}
