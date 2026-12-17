import type { AccessTokenSource } from "../../shared/api/request.types";
import { requestApi } from "../../shared/api/request";
import {
  isStaffAccessDenied,
  parseApiHttpError,
} from "../../shared/api/http-error";
import {
  EMPLOYEES_ENDPOINT,
  CUSTOMERS_ENDPOINT,
  CUSTOMER_ORDERS_ENDPOINT,
  ACCOUNTS_ENDPOINT,
  USER_COMMAND_ERRORS,
} from "./users.constants";
import {
  confirmsCustomerBlock,
  isEmployeeDto,
  parseEmployees,
  parseCustomers,
  parseCustomerDetails,
  parseCustomerOrderPage,
} from "./users.dto";
import { mapEmployee, mapCustomer, mapCustomerDetails } from "./users.mapper";
import type {
  EmployeeDto,
  EmployeesQuery,
  EmployeeCommand,
  UsersCommand,
  UsersCommandOutcome,
  UsersCommandRequest,
  EmployeesReadOutcome,
  CustomersReadOutcome,
  CustomerDetailsOutcome,
  CustomerOrdersOutcome,
  DirectoryReadResponse,
} from "./users.types";

export async function readEmployees(
  accessToken: AccessTokenSource,
  query: EmployeesQuery,
  signal: AbortSignal,
): Promise<EmployeesReadOutcome> {
  const parameters = new URLSearchParams();

  if (query.search !== "") {
    parameters.set("search", query.search);
  }

  if (query.role !== undefined) {
    parameters.set("role", query.role);
  }

  if (query.blocked !== undefined) {
    parameters.set("blocked", String(query.blocked));
  }

  const response = await requestDirectory(
    EMPLOYEES_ENDPOINT,
    parameters,
    accessToken,
    signal,
  );

  if (response.kind !== "received") {
    return response;
  }

  const employees = parseEmployees(response.body);

  if (employees === null) {
    return { kind: "failed" };
  }

  return { kind: "loaded", employees: employees.map(mapEmployee) };
}

export async function readCustomers(
  accessToken: AccessTokenSource,
  search: string,
  signal: AbortSignal,
): Promise<CustomersReadOutcome> {
  const parameters = new URLSearchParams();

  if (search !== "") {
    parameters.set("search", search);
  }

  const response = await requestDirectory(
    CUSTOMERS_ENDPOINT,
    parameters,
    accessToken,
    signal,
  );

  if (response.kind !== "received") {
    return response;
  }

  const customers = parseCustomers(response.body);

  return customers === null
    ? { kind: "failed" }
    : { kind: "loaded", customers: customers.map(mapCustomer) };
}

export async function readCustomerDetails(
  accessToken: AccessTokenSource,
  customerId: string,
  signal: AbortSignal,
): Promise<CustomerDetailsOutcome> {
  const result = await requestApi(
    `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(customerId)}`,
    { method: "GET", accessToken, signal },
  );

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  if (
    result.status === 404 &&
    parseApiHttpError(result.body)?.code === "USER_NOT_FOUND"
  ) {
    return { kind: "missing" };
  }

  const details =
    result.status === 200
      ? parseCustomerDetails(result.body, customerId)
      : null;

  return details === null
    ? { kind: "failed" }
    : { kind: "loaded", customer: mapCustomerDetails(details) };
}

export async function readCustomerOrders(
  accessToken: AccessTokenSource,
  customerId: string,
  cursor: string | null,
  signal: AbortSignal,
): Promise<CustomerOrdersOutcome> {
  const parameters = new URLSearchParams();

  if (cursor !== null) {
    parameters.set("cursor", cursor);
  }

  const result = await requestDirectory(
    `${CUSTOMER_ORDERS_ENDPOINT}/${encodeURIComponent(customerId)}`,
    parameters,
    accessToken,
    signal,
  );

  if (result.kind !== "received") {
    return result;
  }

  const page = parseCustomerOrderPage(result.body);

  return page === null ? { kind: "failed" } : { kind: "loaded", page };
}

async function requestDirectory(
  endpoint: string,
  parameters: URLSearchParams,
  accessToken: AccessTokenSource,
  signal: AbortSignal,
): Promise<DirectoryReadResponse> {
  const path = parameters.size === 0 ? endpoint : `${endpoint}?${parameters}`;
  const result = await requestApi(path, {
    method: "GET",
    accessToken,
    signal,
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind === "aborted") {
    return { kind: "cancelled" };
  }

  return result.kind === "http" && result.status === 200
    ? { kind: "received", body: result.body }
    : { kind: "failed" };
}

export async function sendUsersCommand(
  accessToken: AccessTokenSource,
  command: UsersCommand,
  signal: AbortSignal,
): Promise<UsersCommandOutcome> {
  const request = buildUsersCommandRequest(command);
  const result = await requestApi(request.path, {
    method: request.method,
    accessToken,
    signal,
    body: request.body,
  });

  if (isStaffAccessDenied(result)) {
    return { kind: "session-expired" };
  }

  if (result.kind !== "http") {
    return { kind: "failed" };
  }

  // Подтверждение требует ответа на исходную команду, одного HTTP-статуса мало.
  if (
    result.status === request.expectedStatus &&
    confirmsCommand(result.body, command)
  ) {
    return { kind: "confirmed" };
  }

  const error = parseApiHttpError(result.body);

  if (command.kind === "customer-block") {
    if (result.status === 400 && error?.code === "VALIDATION_ERROR") {
      return { kind: "rejected", message: "Проверьте причину блокировки." };
    }

    return { kind: "failed" };
  }

  const rejection =
    error === null ? undefined : USER_COMMAND_ERRORS[error.code];

  if (rejection !== undefined && rejection.status === result.status) {
    return { kind: "rejected", message: rejection.message };
  }

  return { kind: "failed" };
}

function confirmsCommand(body: unknown, command: UsersCommand): boolean {
  return command.kind === "customer-block"
    ? confirmsCustomerBlock(body, command)
    : isEmployeeDto(body) && matchesCommand(body, command);
}

function buildUsersCommandRequest(command: UsersCommand): UsersCommandRequest {
  if (command.kind === "customer-block") {
    return {
      path: `${ACCOUNTS_ENDPOINT}/${encodeURIComponent(command.id)}/block`,
      method: "PATCH",
      body: command.blocked
        ? { blocked: true, reason: command.reason }
        : { blocked: false },
      expectedStatus: 200,
    };
  }

  if (command.kind === "create") {
    return {
      path: EMPLOYEES_ENDPOINT,
      method: "POST",
      body: {
        name: command.name,
        phoneE164: command.phoneE164,
        role: command.role,
      },
      expectedStatus: 201,
    };
  }

  const path = `${EMPLOYEES_ENDPOINT}/${encodeURIComponent(command.id)}/${command.kind}`;

  if (command.kind === "role") {
    return {
      path,
      method: "PATCH",
      body: { role: command.role },
      expectedStatus: 200,
    };
  }

  return {
    path,
    method: "PATCH",
    body: { enabled: command.enabled },
    expectedStatus: 200,
  };
}

function matchesCommand(user: EmployeeDto, command: EmployeeCommand) {
  if (command.kind === "create") {
    return (
      user.name === command.name &&
      user.phoneE164 === command.phoneE164 &&
      user.role === command.role &&
      user.accessEnabled &&
      !user.accountBlocked
    );
  }

  if (user.id !== command.id) {
    return false;
  }

  if (command.kind === "role") {
    return user.role === command.role;
  }

  // Глобальная блокировка не снимается рабочей командой enabled=true.
  return (
    user.accessEnabled === command.enabled &&
    (!command.enabled || !user.accountBlocked)
  );
}
