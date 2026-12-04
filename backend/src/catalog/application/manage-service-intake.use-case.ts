import type {
  AvailabilityRepository,
  ServiceIntake,
  ServiceIntakeCommand,
} from "./admin-catalog.repository.types";

export class ManageServiceIntakeUseCase {
  constructor(private readonly repository: AvailabilityRepository) {}

  async execute(command: ServiceIntakeCommand): Promise<ServiceIntake> {
    return this.repository.updateServiceIntake(command);
  }
}
