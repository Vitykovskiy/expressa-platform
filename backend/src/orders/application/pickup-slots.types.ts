import type { PickupSlot } from "../domain/order-metadata.types";
import type {
  pickupSlotMinutes,
  serviceTimeZone,
} from "../../service-settings/domain/operating-settings.constants";

export type CustomerPickupSlots = {
  serviceDay: string;
  timeZone: typeof serviceTimeZone;
  slotMinutes: typeof pickupSlotMinutes;
  acceptsNewOrders: boolean;
  slots: readonly (PickupSlot & { available: boolean })[];
};

export interface PickupSlotsReader {
  readPickupSlots(): Promise<CustomerPickupSlots>;
}
