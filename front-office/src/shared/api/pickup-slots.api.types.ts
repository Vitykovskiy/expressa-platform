import type { serviceTimeZone } from "../lib/service-time.constants";
import type { pickupSlotDurationMinutes } from "./pickup-slots.api.constants";

export type PickupChoice = {
  startsAt: string;
  label: string;
  available: boolean;
};

export type PickupAvailability = {
  serviceDay: string;
  serverClock?: { timestamp: number; receivedAt: number };
  acceptsNewOrders: boolean;
  choices: PickupChoice[];
};

export type PickupSlotsResponse = {
  serviceDay: string;
  timeZone: typeof serviceTimeZone;
  slotMinutes: typeof pickupSlotDurationMinutes;
  acceptsNewOrders: boolean;
  slots: { startsAt: string; endsAt: string; available: boolean }[];
};
