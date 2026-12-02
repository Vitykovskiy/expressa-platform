import type { AvailabilityContext } from "./availability.types";

export interface AvailabilityPageProps {
  readonly context: AvailabilityContext;
}

export type AvailabilityScrollElement = globalThis.HTMLElement;
