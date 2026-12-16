import { displayMaskedPhone, displayPhone } from "../../shared/ui/phone/phone";
import type { Employee, EmployeesQuery, Customer } from "./users.types";
import type {
  EmployeePresentation,
  UsersFilter,
  CustomerPresentation,
} from "./components/Users.types";

function userInitials(name: string | null): string {
  if (name === null) {
    return "—";
  }

  const words = name.trim().split(/\s+/);
  const first = words.at(0);
  const last = words.at(-1);

  if (first === undefined || last === undefined || first === "") {
    throw new TypeError("Invalid user name model");
  }

  const initials =
    words.length === 1
      ? Array.from(first).slice(0, 2).join("")
      : Array.from(first).slice(0, 1).join("") +
        Array.from(last).slice(0, 1).join("");

  return initials.toLocaleUpperCase("ru-RU");
}

export function presentEmployee(
  user: Employee,
  identityId: string,
): EmployeePresentation {
  const name = user.name === null ? "Без имени" : user.name;

  return {
    id: user.id,
    name,
    initials: userInitials(user.name),
    phone: displayPhone(user.phone),
    role: user.role,
    workUnavailable: !user.accessEnabled || user.accountBlocked,
    accountBlocked: user.accountBlocked,
    canManage: user.id !== identityId,
  };
}

export function buildEmployeesQuery(
  search: string,
  filter: UsersFilter,
): EmployeesQuery {
  const normalized = normalizeUsersSearch(search);

  switch (filter) {
    case "barista":
      return { search: normalized, role: "barista" };
    case "administrator":
      return { search: normalized, role: "administrator" };
    case "blocked":
      return { search: normalized, blocked: true };
    case "all":
      return { search: normalized };
  }
}

export function normalizeUsersSearch(search: string): string {
  const trimmed = search.trim();

  return /^[+\d\s()-]+$/.test(trimmed) ? trimmed.replace(/\D/g, "") : trimmed;
}

export function presentCustomer(customer: Customer): CustomerPresentation {
  return {
    id: customer.id,
    name: customer.name,
    phone: displayMaskedPhone(customer.phone),
    initials: userInitials(customer.name),
    blocked: customer.blocked,
  };
}
