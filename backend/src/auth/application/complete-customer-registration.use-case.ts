import type { RegisteredAuthUser } from "./auth-repository.types";
import type {
  CustomerRegistrationCommand,
  CustomerRegistrationRepository,
} from "./customer-registration.repository.types";
import type { GetCurrentUserUseCase } from "./get-current-user.use-case";

export class CompleteCustomerRegistrationUseCase {
  constructor(
    private readonly identities: GetCurrentUserUseCase,
    private readonly repository: CustomerRegistrationRepository,
  ) {}

  currentUser(
    accessToken: string,
    sessionId: string,
  ): Promise<RegisteredAuthUser> {
    return this.identities.execute(accessToken, sessionId);
  }

  complete(command: CustomerRegistrationCommand): Promise<RegisteredAuthUser> {
    return this.repository.saveName(command, "register");
  }

  updateName(
    command: CustomerRegistrationCommand,
  ): Promise<RegisteredAuthUser> {
    return this.repository.saveName(command, "rename");
  }
}
