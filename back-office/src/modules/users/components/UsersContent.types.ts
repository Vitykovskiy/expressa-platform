import type { OperationsReadFailure } from "../../../shared/ui/operations/OperationsScreenState.types";
import type { UsersTab } from "../users.types";
import type { UserRowEmits } from "./UserRow.types";
import type {
  EmployeePresentation,
  UsersFilter,
  CustomerPresentation,
} from "./Users.types";

export interface UsersContentProps {
  readonly tab: UsersTab;
  readonly customers: readonly CustomerPresentation[];
  readonly employees: readonly EmployeePresentation[];
  readonly query: string;
  readonly filter: UsersFilter;
  readonly loading: boolean;
  readonly readFailure: OperationsReadFailure | null;
  readonly dialogSuspended: boolean;
}

export interface UsersContentEmits extends UserRowEmits {
  "update:tab": [value: UsersTab];
  "update:query": [value: string];
  "update:filter": [value: UsersFilter];
  create: [trigger: globalThis.HTMLButtonElement];
  customerBlock: [id: string, trigger: globalThis.HTMLButtonElement];
  retry: [];
}

export interface UsersContentHandle {
  focusDirectory(): void;
}
