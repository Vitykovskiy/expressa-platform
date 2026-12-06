import { isRecord } from "./client";
import type { CurrentUserProfile } from "./auth.api.types";

export function isCurrentUserProfile(
  value: unknown,
): value is CurrentUserProfile {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    value.id === "" ||
    typeof value.phoneE164 !== "string" ||
    value.phoneE164 === "" ||
    (value.name !== null &&
      (typeof value.name !== "string" || value.name.trim() === ""))
  ) {
    return false;
  }

  // У клиентского и рабочего аккаунтов разные участия даже при одном телефоне.
  if (value.context === "customer") {
    return (
      value.employee === null &&
      (value.customer === null ||
        (isRecord(value.customer) &&
          isMembershipTimestamp(value.customer.registeredAt) &&
          typeof value.name === "string"))
    );
  }

  return (
    value.context === "staff" &&
    value.customer === null &&
    (value.employee === null ||
      (isRecord(value.employee) &&
        (value.employee.role === "barista" ||
          value.employee.role === "administrator") &&
        typeof value.employee.accessEnabled === "boolean"))
  );
}

function isMembershipTimestamp(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(
      value,
    )
  ) {
    return false;
  }

  if (!Number.isFinite(Date.parse(value)) || Number(value.slice(11, 13)) > 23) {
    return false;
  }

  const date = value.slice(0, 10);

  return new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}
