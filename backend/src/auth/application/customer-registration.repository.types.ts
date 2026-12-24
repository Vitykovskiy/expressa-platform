import type { RegisteredAuthUser } from "./auth-repository.types";

export type CustomerRegistrationCommand = {
  userId: string;
  sessionId: string;
  name: string;
};

export interface CustomerRegistrationRepository {
  saveName(
    command: CustomerRegistrationCommand,
    operation: "register" | "rename",
  ): Promise<RegisteredAuthUser>;
}
