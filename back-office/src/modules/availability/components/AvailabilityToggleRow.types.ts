import type { AvailabilityItem } from "../availability.types";

export interface AvailabilityToggleRowProps {
  readonly item: AvailabilityItem;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly divider: boolean;
}
