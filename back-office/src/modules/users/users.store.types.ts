import type { Customer } from "./users.types";

export type UsersReadPhase = "idle" | "loading" | "ready" | "error";

export interface CustomerDirectory {
  readonly records: readonly Customer[];
  readonly query: string;
  readonly phase: UsersReadPhase;
  readonly hasSnapshot: boolean;
  readonly error: string | null;
}
