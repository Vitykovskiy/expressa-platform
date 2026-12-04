import type {
  AvailabilityGroup,
  AvailabilityTarget,
} from "../availability.types";

export interface AvailabilityGroupsProps {
  readonly groups: readonly AvailabilityGroup[];
  readonly pendingChange: AvailabilityTarget | null;
  readonly disabled: boolean;
}
