import type { PickupSlot } from "../domain/order-metadata.types";
import type { serviceTimeZone } from "../../service-settings/domain/operating-settings.constants";

export type CustomerPickupSlots = {
  serviceDay: string;
  timeZone: typeof serviceTimeZone;
  slotMinutes: 10;
  acceptsNewOrders: boolean;
  slots: readonly (PickupSlot & { available: boolean })[];
};

export interface PickupSlotsReader {
  readPickupSlots(): Promise<CustomerPickupSlots>;
}
