import type { OperationsReadFailure } from "../../shared/ui/operations/OperationsScreenState.types";
import type { UsersTab } from "./users.types";
import type {
  CreateUserInput,
  EmployeePresentation,
  CustomerPresentation,
  UserRole,
  UsersDialog,
  UsersFilter,
  EmployeeDraftErrors,
  EmployeeFormProps,
} from "./components/Users.types";

export interface UsersPageProps extends EmployeeFormProps {
  readonly tab: UsersTab;
  readonly customers: readonly CustomerPresentation[];
  readonly employees: readonly EmployeePresentation[];
  readonly query: string;
  readonly filter: UsersFilter;
  readonly loading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly dialog: UsersDialog | null;
  readonly createErrors: EmployeeDraftErrors | null;
}

export interface UsersPageEmits {
  "update:tab": [value: UsersTab];
  "update:query": [value: string];
  "update:filter": [value: UsersFilter];
  submit: [];
  openCreate: [];
  openRole: [user: EmployeePresentation];
  openAccess: [user: EmployeePresentation];
  closeDialog: [];
  retry: [];
  updateDraft: [input: CreateUserInput];
  selectRole: [role: UserRole];
}
