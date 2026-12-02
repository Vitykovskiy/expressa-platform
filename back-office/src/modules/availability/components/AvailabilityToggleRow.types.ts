import type {
  AvailabilityItem,
  AvailabilityPendingChange,
} from "../availability.types";

export interface AvailabilityToggleRowProps {
  readonly item: AvailabilityItem;
  readonly disabled: boolean;
  readonly pendingPhase: AvailabilityPendingChange["phase"] | null;
  readonly divider: boolean;
}
