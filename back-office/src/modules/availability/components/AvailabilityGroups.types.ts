import type {
  AvailabilityGroup,
  AvailabilityPendingChange,
} from "../availability.types";

export interface AvailabilityGroupsProps {
  readonly groups: readonly AvailabilityGroup[];
  readonly pendingChange: AvailabilityPendingChange | null;
  readonly disabled: boolean;
}
