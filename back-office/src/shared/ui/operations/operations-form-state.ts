import type { OperationsFormState } from "./operations-form-state.types";

export function getOperationsFormState(
  dirty: boolean,
  pending: boolean,
): OperationsFormState {
  if (pending) {
    return "pending";
  }

  return dirty ? "dirty" : "clean";
}
