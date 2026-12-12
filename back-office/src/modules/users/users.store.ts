import { defineStore } from "pinia";
import { computed, onScopeDispose, readonly, shallowRef } from "vue";
import { getOperationsFormState } from "../../shared/ui/operations/operations-form-state";
import { useOperationNoticeStore } from "../../shared/ui/SourceToast/operation-notice.store";
import { readEmployees, readCustomers, sendUsersCommand } from "./users.api";
import { DEFAULT_EMPLOYEE_ROLE } from "./users.constants";
import { validateEmployeeDraft } from "./users.validation";
import type {
  Employee,
  EmployeeRole,
  UsersCommand,
  UsersContext,
  UsersTab,
} from "./users.types";
import type {
  CreateUserInput,
  UsersDialog,
  UsersFilter,
} from "./components/Users.types";
import { USERS_MESSAGES } from "./users.store.constants";
import {
  presentEmployee,
  presentCustomer,
  buildEmployeesQuery,
  normalizeUsersSearch,
} from "./users.presenter";
import type { UsersReadPhase, CustomerDirectory } from "./users.store.types";

export const useUsersStore = defineStore("staff-users", () => {
  const notice = useOperationNoticeStore();
  const records = shallowRef<readonly Employee[]>([]);
  const tab = shallowRef<UsersTab>("employees");
  const customerDirectory = shallowRef<CustomerDirectory>({
    records: [],
    query: "",
    phase: "idle",
    hasSnapshot: false,
    readFailed: false,
  });
  const query = shallowRef("");
  const filter = shallowRef<UsersFilter>("all");
  const phase = shallowRef<UsersReadPhase>("idle");
  const hasSnapshot = shallowRef(false);
  const readFailed = shallowRef(false);
  const readRevision = shallowRef(0);
  const dialog = shallowRef<UsersDialog | null>(null);
  const commandController = shallowRef<AbortController | null>(null);
  const sessionExpired = shallowRef(false);
  const scrollTop = shallowRef(0);
  let sessionContext: UsersContext | null = null;
  let readController: AbortController | null = null;
  let pageActive = false;

  const employees = computed(() => {
    const currentRecords = records.value;
    const requestContext = sessionContext;

    if (requestContext === null) {
      return [];
    }

    return currentRecords.map((user) =>
      presentEmployee(user, requestContext.identityId),
    );
  });
  const customers = computed(() =>
    customerDirectory.value.records.map(presentCustomer),
  );
  const activeQuery = computed(() =>
    tab.value === "employees" ? query.value : customerDirectory.value.query,
  );
  const activePhase = computed(() =>
    tab.value === "employees" ? phase.value : customerDirectory.value.phase,
  );
  const activeReadFailed = computed(() =>
    tab.value === "employees"
      ? readFailed.value
      : customerDirectory.value.readFailed,
  );
  const createForm = computed(() =>
    dialog.value?.kind === "create"
      ? validateEmployeeDraft(dialog.value.draft)
      : null,
  );
  const createErrors = computed(() => createForm.value?.errors ?? null);
  const formState = computed(() =>
    getOperationsFormState(
      hasDraftChanges(dialog.value),
      commandController.value !== null,
    ),
  );
  const submitting = computed(() => formState.value === "pending");
  const submittableCommand = computed(() =>
    formState.value === "dirty" && dialog.value !== null
      ? createCommand(dialog.value)
      : null,
  );
  const canSubmit = computed(() => submittableCommand.value !== null);
  const busy = computed(() => dialog.value !== null || submitting.value);

  function clear() {
    sessionContext = null;
    pageActive = false;
    readController?.abort();
    commandController.value?.abort();
    readController = null;
    commandController.value = null;
    records.value = [];
    tab.value = "employees";
    customerDirectory.value = {
      records: [],
      query: "",
      phase: "idle",
      hasSnapshot: false,
      readFailed: false,
    };
    query.value = "";
    filter.value = "all";
    phase.value = "idle";
    hasSnapshot.value = false;
    readFailed.value = false;
    dialog.value = null;
    sessionExpired.value = false;
    scrollTop.value = 0;
  }

  function expireSession() {
    clear();
    sessionExpired.value = true;
  }

  async function activate(nextContext: UsersContext) {
    if (nextContext.role !== "administrator") {
      expireSession();

      return;
    }

    if (
      sessionContext?.identityId !== nextContext.identityId ||
      sessionContext.accessToken !== nextContext.accessToken
    ) {
      clear();
      sessionContext = { ...nextContext };
    }

    pageActive = true;

    if (readController === null && !submitting.value) {
      await load();
    }
  }

  function deactivate() {
    pageActive = false;

    readController?.abort();
    readController = null;

    if (phase.value === "loading") {
      phase.value = hasSnapshot.value ? "ready" : "idle";
    }

    if (customerDirectory.value.phase === "loading") {
      customerDirectory.value = {
        ...customerDirectory.value,
        phase: customerDirectory.value.hasSnapshot ? "ready" : "idle",
      };
    }
  }

  function rememberScroll(identityId: string, position: number) {
    if (
      sessionContext?.identityId === identityId &&
      Number.isFinite(position) &&
      position >= 0
    ) {
      scrollTop.value = position;
    }
  }

  async function load() {
    const requestContext = sessionContext;

    if (requestContext === null || requestContext.role !== "administrator") {
      return;
    }

    if (tab.value === "customers") {
      return loadCustomerDirectory(requestContext);
    }

    readController?.abort();
    const controller = new AbortController();

    readController = controller;
    phase.value = "loading";
    const outcome = await readEmployees(
      requestContext.accessToken,
      buildEmployeesQuery(query.value, filter.value),
      controller.signal,
    );

    // Отмена запроса не гарантирует, что его завершение не придёт позже.
    if (sessionContext !== requestContext || readController !== controller) {
      return;
    }

    readController = null;

    if (outcome.kind === "session-expired") {
      expireSession();

      return;
    }

    if (outcome.kind === "loaded") {
      records.value = outcome.employees;
      hasSnapshot.value = true;
      phase.value = "ready";
      readFailed.value = false;
      readRevision.value += 1;

      return;
    }

    phase.value = hasSnapshot.value ? "ready" : "error";

    if (outcome.kind !== "cancelled") {
      readFailed.value = true;
    }
  }

  async function loadCustomerDirectory(requestContext: UsersContext) {
    readController?.abort();
    const controller = new AbortController();
    const requestedSearch = normalizeUsersSearch(customerDirectory.value.query);

    readController = controller;
    customerDirectory.value = {
      ...customerDirectory.value,
      phase: "loading",
    };
    const outcome = await readCustomers(
      requestContext.accessToken,
      requestedSearch,
      controller.signal,
    );

    if (
      sessionContext !== requestContext ||
      readController !== controller ||
      tab.value !== "customers"
    ) {
      return;
    }

    readController = null;

    if (outcome.kind === "session-expired") {
      expireSession();

      return;
    }

    if (outcome.kind === "loaded") {
      customerDirectory.value = {
        ...customerDirectory.value,
        records: outcome.customers,
        phase: "ready",
        hasSnapshot: true,
        readFailed: false,
      };
      readRevision.value += 1;

      const current = dialog.value;

      if (current?.kind === "customer-block") {
        const customer = outcome.customers.find(
          (record) => record.id === current.customer.id,
        );

        if (customer?.blocked !== current.customer.blocked) {
          dialog.value = null;
        }
      }

      return;
    }

    const previous = customerDirectory.value;

    customerDirectory.value = {
      ...previous,
      phase: previous.hasSnapshot ? "ready" : "error",
      readFailed: outcome.kind !== "cancelled",
    };
  }

  function selectTab(value: UsersTab) {
    if (value === tab.value) {
      return;
    }

    // Диалог и его черновик принадлежат текущей вкладке.
    if (busy.value) {
      return;
    }

    readController?.abort();
    readController = null;
    phase.value = hasSnapshot.value ? "ready" : "idle";
    customerDirectory.value = {
      ...customerDirectory.value,
      phase: customerDirectory.value.hasSnapshot ? "ready" : "idle",
    };
    tab.value = value;
    scrollTop.value = 0;

    if (pageActive) {
      void load();
    }
  }

  function selectQuery(value: string) {
    if (tab.value === "employees") {
      query.value = value;
    } else {
      customerDirectory.value = { ...customerDirectory.value, query: value };
    }

    if (pageActive && !submitting.value) {
      void load();
    }
  }

  function selectFilter(value: UsersFilter) {
    if (tab.value !== "employees") {
      return;
    }

    filter.value = value;

    if (pageActive && !submitting.value) {
      void load();
    }
  }

  function openCreate() {
    if (
      tab.value !== "employees" ||
      sessionContext === null ||
      sessionContext.role !== "administrator" ||
      busy.value
    ) {
      return;
    }

    dialog.value = {
      kind: "create",
      draft: { name: "", phone: "", role: DEFAULT_EMPLOYEE_ROLE },
    };
  }

  function openUser(userId: string, kind: "role" | "access") {
    if (
      sessionContext === null ||
      tab.value !== "employees" ||
      sessionContext.role !== "administrator" ||
      userId === sessionContext.identityId ||
      busy.value
    ) {
      return;
    }

    const current = records.value.find((record) => record.id === userId);

    if (current === undefined) {
      return;
    }

    const target = presentEmployee(current, sessionContext.identityId);
    const accessAction = target.workUnavailable ? "unblock" : "block";

    dialog.value = {
      kind: kind === "role" ? "role" : accessAction,
      user: target,
      selectedRole: target.role,
    };
  }

  function closeDialog() {
    if (submitting.value) {
      return;
    }

    dialog.value = null;
  }

  function openCustomerBlock(customerId: string) {
    if (
      sessionContext?.role !== "administrator" ||
      tab.value !== "customers" ||
      busy.value
    ) {
      return;
    }

    const customer = customerDirectory.value.records.find(
      (record) => record.id === customerId,
    );

    if (customer !== undefined) {
      dialog.value = {
        kind: "customer-block",
        customer: presentCustomer(customer),
        reason: "",
      };
    }
  }

  function updateReason(reason: string) {
    if (dialog.value?.kind === "customer-block" && !submitting.value) {
      dialog.value = { ...dialog.value, reason };
    }
  }

  function updateDraft(draft: CreateUserInput) {
    if (dialog.value?.kind === "create" && !submitting.value) {
      dialog.value = { kind: "create", draft: { ...draft } };
    }
  }

  function selectRole(role: EmployeeRole) {
    if (dialog.value?.kind === "role" && !submitting.value) {
      dialog.value = { ...dialog.value, selectedRole: role };
    }
  }

  async function submit() {
    const command = submittableCommand.value;
    const requestContext = sessionContext;

    if (command === null || requestContext === null || !pageActive) {
      return;
    }

    // Успешная запись перечитает список; до результата продолжается текущий поиск.
    const controller = new AbortController();

    commandController.value = controller;
    notice.clear("users");
    const outcome = await sendUsersCommand(
      requestContext.accessToken,
      command,
      controller.signal,
    );

    if (
      sessionContext !== requestContext ||
      commandController.value !== controller
    ) {
      return;
    }

    commandController.value = null;

    if (outcome.kind === "session-expired") {
      expireSession();

      return;
    }

    if (outcome.kind !== "confirmed") {
      notice.show(
        "error",
        outcome.kind === "rejected"
          ? outcome.message
          : commandFailureMessage(command),
        "users",
      );

      if (command.kind === "customer-block" && pageActive) {
        void load();
      }

      return;
    }

    dialog.value = null;
    notice.show("success", commandSuccessMessage(command), "users");

    if (pageActive) {
      void load();
    }
  }

  function createCommand(current: UsersDialog): UsersCommand | null {
    if (current.kind === "create") {
      return createForm.value?.command ?? null;
    }

    if (current.kind === "role") {
      return { kind: "role", id: current.user.id, role: current.selectedRole };
    }

    if (current.kind === "customer-block") {
      const { id, blocked } = current.customer;
      const { phase: customerPhase, readFailed } = customerDirectory.value;

      if (customerPhase !== "ready" || readFailed) {
        return null;
      }

      if (blocked) {
        return { kind: "customer-block", id, blocked: false };
      }

      const reason = current.reason.trim();

      return reason === ""
        ? null
        : { kind: "customer-block", id, blocked: true, reason };
    }

    return {
      kind: "access",
      id: current.user.id,
      enabled: current.kind === "unblock",
    };
  }

  onScopeDispose(clear);

  return {
    employees,
    customers,
    tab: readonly(tab),
    selectTab,
    query: activeQuery,
    filter: readonly(filter),
    phase: activePhase,
    readFailed: activeReadFailed,
    readRevision: readonly(readRevision),
    dialog: readonly(dialog),
    formState,
    canSubmit,
    createErrors,
    busy,
    sessionExpired: readonly(sessionExpired),
    scrollTop: readonly(scrollTop),
    rememberScroll,
    activate,
    deactivate,
    clear,
    load,
    selectQuery,
    selectFilter,
    openCreate,
    openUser,
    openCustomerBlock,
    closeDialog,
    updateDraft,
    updateReason,
    selectRole,
    submit,
  };
});

function hasDraftChanges(current: UsersDialog | null): boolean {
  if (current === null) {
    return false;
  }

  if (current.kind === "create") {
    const { name, phone, role } = current.draft;

    return name !== "" || phone !== "" || role !== DEFAULT_EMPLOYEE_ROLE;
  }

  return current.kind !== "role" || current.selectedRole !== current.user.role;
}

function commandFailureMessage(command: UsersCommand): string {
  switch (command.kind) {
    case "create":
      return USERS_MESSAGES.createFailed;
    case "role":
      return USERS_MESSAGES.roleFailed;
    case "access":
      return USERS_MESSAGES.accessFailed;
    case "customer-block":
      return USERS_MESSAGES.customerBlockUnconfirmed;
  }
}

function commandSuccessMessage(command: UsersCommand): string {
  switch (command.kind) {
    case "create":
      return USERS_MESSAGES.created;
    case "role":
      return USERS_MESSAGES.roleChanged;
    case "access":
      return command.enabled
        ? USERS_MESSAGES.accessRestored
        : USERS_MESSAGES.accessRevoked;
    case "customer-block":
      return command.blocked
        ? USERS_MESSAGES.customerBlocked
        : USERS_MESSAGES.customerUnblocked;
  }
}
