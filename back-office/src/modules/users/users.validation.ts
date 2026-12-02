import { USER_PHONE_PATTERN } from "./users.constants";
import { USERS_MESSAGES } from "./users.store.constants";
import type { CreateUserInput } from "./components/Users.types";
import type { EmployeeCommand } from "./users.types";

export function validateEmployeeDraft(draft: Readonly<CreateUserInput>) {
  const name = draft.name.trim();
  const phoneE164 = draft.phone.replace(/[\s()-]/g, "");
  const validPhone = USER_PHONE_PATTERN.test(phoneE164);
  const command: EmployeeCommand | null =
    name !== "" && validPhone
      ? { kind: "create", name, phoneE164, role: draft.role }
      : null;

  return {
    command,
    errors: {
      name: draft.name !== "" && name === "" ? USERS_MESSAGES.invalidName : "",
      phone:
        draft.phone !== "" && !validPhone ? USERS_MESSAGES.invalidPhone : "",
    },
  };
}
